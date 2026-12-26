(function (global) {
  "use strict";

  const state = {
    transactionId: null,
    linkedPrescriptionId: null,
    blockedPrescriptionReason: "",
    patient: {
      patientName: "",
      patientId: "",
      age: "",
      gender: "Male",
      doctorName: "",
      prescriptionDate: "",
    },
    draft: {
      query: "",
      medicine: null,
      batchId: "",
      qty: 1,
      discountPct: 0,
    },
    billItems: [],
    paymentMethod: "Cash",
    lastCompletedBill: null,
  };

  function resetDraft() {
    state.draft = {
      query: "",
      medicine: null,
      batchId: "",
      qty: 1,
      discountPct: 0,
    };
  }

  function resetAll(todayISO) {
    state.transactionId = global.MediSphere.storage.uid("tx");
    state.linkedPrescriptionId = null;
    state.blockedPrescriptionReason = "";
    state.patient = {
      patientName: "",
      patientId: "",
      age: "",
      gender: "Male",
      doctorName: "",
      prescriptionDate: todayISO,
    };
    state.billItems = [];
    state.paymentMethod = "Cash";
    state.lastCompletedBill = null;
    resetDraft();
  }

  function prefillFromPrescription(rx) {
    const todayISO = global.MediSphere.storage.formatDateISO(new Date());
    resetAll(todayISO);
    state.linkedPrescriptionId = rx.id;
    state.patient = {
      patientName: rx.patientName || "",
      patientId: rx.patientId || "",
      age: rx.age ? String(rx.age) : "",
      gender: rx.gender || "Male",
      doctorName: rx.doctorName || "",
      prescriptionDate: rx.prescriptionDate || todayISO,
    };
    if (rx.checkWithDoctor) {
      state.blockedPrescriptionReason =
        rx.clarificationNote ||
        "This paper prescription is marked 'Check with doctor'. Resolve clarification in Prescriptions before billing.";
    }
  }

  function render(container, params) {
    const { storage, calc, app, receipt } = global.MediSphere;
    const { escapeHTML, formatCurrency, formatDateISO } = storage;
    const todayISO = formatDateISO(new Date());

    if (params && params.rxId) {
      const rx = storage.getPrescriptions().find((r) => r.id === params.rxId);
      if (rx) prefillFromPrescription(rx);
    } else if (!state.transactionId) {
      resetAll(todayISO);
    }

    const medicines = storage.getMedicines();
    const prescriptions = storage.getPrescriptions().filter((r) => r.status !== "Dispensed");
    const session = storage.getSession();

    const linkedRx = state.linkedPrescriptionId
      ? storage.getPrescriptions().find((r) => r.id === state.linkedPrescriptionId)
      : null;

    let activeFocusIndex = -1;
    let currentSuggestions = [];

    function getRemainingBatchQty(medicineId, batchId) {
      const med = medicines.find((m) => m.id === medicineId);
      if (!med) return 0;
      const batch = (med.batches || []).find((b) => b.batchId === batchId);
      if (!batch || calc.daysUntilExpiry(batch.expiryDate) < 0) return 0;
      const alreadyInBill = state.billItems
        .filter((it) => it.medicineId === medicineId && it.batchId === batchId)
        .reduce((s, it) => s + Number(it.qty), 0);
      return Math.max(0, Number(batch.qty) - alreadyInBill);
    }

    function selectMedicineForDraft(med) {
      const validBatches = calc.getValidBatchesFEFO(med);
      if (validBatches.length === 0) {
        app.toast(
          `${med.brandName} (${med.strength}) has no valid non-expired stock available.`,
          "error"
        );
        return;
      }
      // Automatically select earliest-expiring valid batch with remaining qty > 0
      const firstAvailable =
        validBatches.find((b) => getRemainingBatchQty(med.id, b.batchId) > 0) || validBatches[0];
      state.draft.medicine = med;
      state.draft.query = `${med.brandName} (${med.genericName}) — ${med.strength}`;
      state.draft.batchId = firstAvailable.batchId;
      state.draft.qty = 1;
      state.draft.discountPct = 0;
      renderView();
    }

    function renderView() {
      const totals = calc.calculateBillTotals(state.billItems);
      const selectedMed = state.draft.medicine
        ? medicines.find((m) => m.id === state.draft.medicine.id)
        : null;
      const validBatches = selectedMed ? calc.getValidBatchesFEFO(selectedMed) : [];
      const selectedBatch =
        validBatches.find((b) => b.batchId === state.draft.batchId) || validBatches[0] || null;
      const availableInSelectedBatch =
        selectedMed && selectedBatch
          ? getRemainingBatchQty(selectedMed.id, selectedBatch.batchId)
          : 0;

      const rxGuideHtml = linkedRx
        ? `
          <div class="alert-banner ${linkedRx.checkWithDoctor ? "alert-error" : "alert-warning"}">
            <div>
              <strong>Linked Paper Prescription (${escapeHTML(linkedRx.patientId)}):</strong>
              ${
                linkedRx.checkWithDoctor
                  ? `BLOCKED — Marked "Check with doctor": ${escapeHTML(linkedRx.clarificationNote || "Clarification pending.")}`
                  : `Prescribed items: ${(linkedRx.items || [])
                      .map((ri) => `${escapeHTML(ri.medicineName)} ${escapeHTML(ri.strength)} (Qty ${ri.quantity})`)
                      .join(" • ")}`
              }
            </div>
            ${
              linkedRx.checkWithDoctor
                ? `<button type="button" class="btn btn-outline btn-sm" id="bill-goto-rx">Resolve in Prescriptions</button>`
                : `<button type="button" class="btn btn-outline btn-sm" id="bill-unlink-rx">Unlink</button>`
            }
          </div>
        `
        : "";

      const successBannerHtml = state.lastCompletedBill
        ? `
          <div class="alert-banner alert-success">
            <div>
              <strong>Bill Confirmed!</strong> Invoice <strong>${escapeHTML(state.lastCompletedBill.billNumber)}</strong> saved (${formatCurrency(state.lastCompletedBill.grandTotal)} via ${escapeHTML(state.lastCompletedBill.paymentMethod)}). Stock deducted automatically.
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-primary btn-sm" id="bill-print-last">Print Bill</button>
              <button type="button" class="btn btn-outline btn-sm" id="bill-start-next">New Bill</button>
            </div>
          </div>
        `
        : "";

      container.innerHTML = `
        <div class="page-header">
          <div>
            <h2>New Billing Counter</h2>
            <p>Enter paper prescription details, verify exact medicine &amp; strength, apply FEFO batch stock, and generate receipt.</p>
          </div>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
            <select id="bill-load-rx" aria-label="Load pending paper prescription">
              <option value="">Load Pending Paper Prescription (Optional)...</option>
              ${prescriptions
                .map(
                  (rx) =>
                    `<option value="${escapeHTML(rx.id)}" ${
                      rx.id === state.linkedPrescriptionId ? "selected" : ""
                    }>${escapeHTML(rx.patientName)} (${escapeHTML(rx.patientId)}) — ${escapeHTML(rx.doctorName)}${
                      rx.checkWithDoctor ? " [CHECK WITH DOCTOR]" : ""
                    }</option>`
                )
                .join("")}
            </select>
            <button type="button" class="btn btn-outline" id="bill-clear-all">Clear Form</button>
          </div>
        </div>

        ${successBannerHtml}
        ${rxGuideHtml}

        <div class="billing-layout">
          <div>
            <div class="card" style="margin-bottom:16px;">
              <h3 class="card-title">1. Patient &amp; Paper Prescription Information</h3>
              <div class="form-grid">
                <div class="field">
                  <label for="pt-name">Patient Name *</label>
                  <input id="pt-name" type="text" value="${escapeHTML(state.patient.patientName)}" placeholder="Full name" required />
                </div>
                <div class="field">
                  <label for="pt-id">Patient ID *</label>
                  <input id="pt-id" type="text" value="${escapeHTML(state.patient.patientId)}" placeholder="e.g. PAT-2026-130" required />
                </div>
                <div class="field">
                  <label for="pt-age">Age *</label>
                  <input id="pt-age" type="number" min="0" max="130" value="${escapeHTML(state.patient.age)}" placeholder="Years" required />
                </div>
                <div class="field">
                  <label for="pt-gender">Gender *</label>
                  <select id="pt-gender">
                    <option value="Male" ${state.patient.gender === "Male" ? "selected" : ""}>Male</option>
                    <option value="Female" ${state.patient.gender === "Female" ? "selected" : ""}>Female</option>
                    <option value="Other" ${state.patient.gender === "Other" ? "selected" : ""}>Other</option>
                  </select>
                </div>
                <div class="field">
                  <label for="pt-doctor">Doctor's Name *</label>
                  <input id="pt-doctor" type="text" value="${escapeHTML(state.patient.doctorName)}" placeholder="e.g. Dr. Kavita Rao" required />
                </div>
                <div class="field">
                  <label for="pt-rx-date">Prescription Date *</label>
                  <input id="pt-rx-date" type="date" value="${escapeHTML(state.patient.prescriptionDate)}" required />
                </div>
              </div>
            </div>

            <div class="card" style="margin-bottom:16px;">
              <h3 class="card-title">
                <span>2. Manual Medicine Entry</span>
                <small style="font-weight:500;color:var(--text-muted);">FEFO auto-selects earliest valid batch · No auto-substitution</small>
              </h3>

              <div class="field autocomplete-wrap">
                <label for="med-search-input">Search Medicine (type at least 2 letters — matches Brand or Generic name)</label>
                <input
                  id="med-search-input"
                  type="text"
                  autocomplete="off"
                  value="${escapeHTML(state.draft.query)}"
                  placeholder="Type e.g. 'pa' for Paracetamol / Pantoprazole, or 'amox'..."
                />
                <div id="med-autocomplete-list" class="autocomplete-list" style="display:none;"></div>
              </div>

              <div class="form-grid">
                <div class="field">
                  <label>Brand Name</label>
                  <input type="text" readonly value="${escapeHTML(selectedMed ? selectedMed.brandName : "")}" placeholder="Select medicine" />
                </div>
                <div class="field">
                  <label>Generic Name</label>
                  <input type="text" readonly value="${escapeHTML(selectedMed ? selectedMed.genericName : "")}" placeholder="—" />
                </div>
                <div class="field">
                  <label>Exact Strength &amp; Form</label>
                  <input type="text" readonly value="${escapeHTML(selectedMed ? `${selectedMed.strength} (${selectedMed.form})` : "")}" placeholder="—" />
                </div>

                <div class="field">
                  <label for="draft-batch">Valid Batch (Earliest Expiry First)</label>
                  <select id="draft-batch" ${!selectedMed ? "disabled" : ""}>
                    ${
                      validBatches.length === 0
                        ? `<option value="">No valid batch</option>`
                        : validBatches
                            .map(
                              (b) =>
                                `<option value="${escapeHTML(b.batchId)}" ${
                                  selectedBatch && b.batchId === selectedBatch.batchId ? "selected" : ""
                                }>${escapeHTML(b.batchNumber)} · Exp ${escapeHTML(b.expiryDate)} (Avail: ${getRemainingBatchQty(selectedMed.id, b.batchId)})</option>`
                            )
                            .join("")
                    }
                  </select>
                </div>

                <div class="field">
                  <label>Available Stock / Expiry</label>
                  <input type="text" readonly value="${
                    selectedBatch
                      ? `${availableInSelectedBatch} units · Exp ${selectedBatch.expiryDate}`
                      : "0 units"
                  }" />
                </div>

                <div class="field">
                  <label>MRP (GST-Inclusive) &amp; GST %</label>
                  <input type="text" readonly value="${
                    selectedMed ? `${formatCurrency(selectedMed.mrp)} (${selectedMed.gstPct}% GST incl.)` : "—"
                  }" />
                </div>

                <div class="field">
                  <label for="draft-qty">Quantity *</label>
                  <input id="draft-qty" type="number" min="1" max="${Math.max(1, availableInSelectedBatch)}" value="${state.draft.qty}" ${
                    !selectedBatch ? "disabled" : ""
                  } />
                </div>

                <div class="field">
                  <label for="draft-discount">Discount (%)</label>
                  <input id="draft-discount" type="number" min="0" max="100" step="0.5" value="${state.draft.discountPct}" ${
                    !selectedBatch ? "disabled" : ""
                  } />
                </div>

                <div class="field" style="justify-content:flex-end;">
                  <button type="button" class="btn btn-teal" id="btn-add-medicine" ${
                    !selectedBatch || availableInSelectedBatch <= 0 ? "disabled" : ""
                  }>
                    + Add Medicine
                  </button>
                </div>
              </div>
            </div>

            <div class="card">
              <h3 class="card-title">3. Selected Medicines for Billing (${state.billItems.length})</h3>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Medicine &amp; Strength</th>
                      <th>Batch / Exp</th>
                      <th>Qty</th>
                      <th>MRP</th>
                      <th>Disc %</th>
                      <th>Incl. GST</th>
                      <th>Line Total</th>
                      <th>Remove</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${
                      state.billItems.length === 0
                        ? `<tr><td colspan="8" style="text-align:center;color:var(--text-light);">No medicines added yet. Search and add medicines above.</td></tr>`
                        : state.billItems
                            .map((item, idx) => {
                              const line = calc.calculateLineItem(item);
                              return `
                          <tr>
                            <td>
                              <strong>${escapeHTML(item.brandName)}</strong><br/>
                              <small>${escapeHTML(item.genericName)} · ${escapeHTML(item.strength)} (${escapeHTML(item.form)})</small>
                            </td>
                            <td>${escapeHTML(item.batchNumber)}<br/><small>${escapeHTML(item.expiryDate)}</small></td>
                            <td>${item.qty}</td>
                            <td>${formatCurrency(item.mrp)}</td>
                            <td>${item.discountPct}%</td>
                            <td>${item.gstPct}% (${formatCurrency(line.gstAmount)})</td>
                            <td><strong>${formatCurrency(line.lineTotal)}</strong></td>
                            <td>
                              <button type="button" class="btn btn-danger btn-sm btn-remove-line" data-index="${idx}">
                                Remove Medicine
                              </button>
                            </td>
                          </tr>
                        `;
                            })
                            .join("")
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <aside class="card" style="position:sticky;top:84px;">
            <h3 class="card-title">Bill Summary &amp; Payment</h3>
            <div class="summary-row"><span>Subtotal (MRP)</span><span>${formatCurrency(totals.subtotal)}</span></div>
            <div class="summary-row"><span>Total Discount</span><span>- ${formatCurrency(totals.totalDiscount)}</span></div>
            <div class="summary-row"><span>Taxable Value</span><span>${formatCurrency(totals.totalTaxable)}</span></div>
            <div class="summary-row"><span>Extracted GST (Included)</span><span>${formatCurrency(totals.totalGst)}</span></div>
            <div class="summary-row grand"><span>Grand Total</span><span>${formatCurrency(totals.grandTotal)}</span></div>

            <p style="font-size:0.78rem;color:var(--text-light);margin:6px 0 16px;">
              GST Rule: MRP is GST-inclusive. GST is extracted from the discounted payable total and never added on top again.
            </p>

            <div class="field">
              <label for="bill-payment-method">Payment Method</label>
              <select id="bill-payment-method">
                <option value="Cash" ${state.paymentMethod === "Cash" ? "selected" : ""}>Cash</option>
                <option value="Card" ${state.paymentMethod === "Card" ? "selected" : ""}>Card</option>
                <option value="UPI" ${state.paymentMethod === "UPI" ? "selected" : ""}>UPI</option>
              </select>
            </div>

            <button
              type="button"
              class="btn btn-primary"
              style="width:100%;padding:12px;font-size:1rem;"
              id="btn-generate-bill"
              ${state.billItems.length === 0 || Boolean(state.blockedPrescriptionReason) ? "disabled" : ""}
            >
              Generate Bill (${formatCurrency(totals.grandTotal)})
            </button>
          </aside>
        </div>
      `;

      // Bind Patient Inputs
      const bindPatientField = (id, key) => {
        const el = container.querySelector(id);
        if (el) {
          el.addEventListener("input", () => {
            state.patient[key] = el.value;
          });
        }
      };
      bindPatientField("#pt-name", "patientName");
      bindPatientField("#pt-id", "patientId");
      bindPatientField("#pt-age", "age");
      bindPatientField("#pt-gender", "gender");
      bindPatientField("#pt-doctor", "doctorName");
      bindPatientField("#pt-rx-date", "prescriptionDate");

      // Load Pending Prescription
      const rxSelect = container.querySelector("#bill-load-rx");
      rxSelect.addEventListener("change", () => {
        if (!rxSelect.value) return;
        const rx = storage.getPrescriptions().find((r) => r.id === rxSelect.value);
        if (rx) {
          prefillFromPrescription(rx);
          renderView();
        }
      });

      const gotoRxBtn = container.querySelector("#bill-goto-rx");
      if (gotoRxBtn) {
        gotoRxBtn.addEventListener("click", () => app.navigate("prescriptions"));
      }
      const unlinkBtn = container.querySelector("#bill-unlink-rx");
      if (unlinkBtn) {
        unlinkBtn.addEventListener("click", () => {
          state.linkedPrescriptionId = null;
          state.blockedPrescriptionReason = "";
          renderView();
        });
      }

      // Clear Form
      container.querySelector("#bill-clear-all").addEventListener("click", () => {
        resetAll(todayISO);
        renderView();
      });

      if (state.lastCompletedBill) {
        container.querySelector("#bill-print-last").addEventListener("click", () => {
          receipt.openReceiptModal(state.lastCompletedBill);
        });
        container.querySelector("#bill-start-next").addEventListener("click", () => {
          resetAll(todayISO);
          renderView();
        });
      }

      // Autocomplete Search (>= 2 characters, brand + generic, keyboard + mouse)
      const searchInput = container.querySelector("#med-search-input");
      const acList = container.querySelector("#med-autocomplete-list");

      function updateSuggestions() {
        const q = searchInput.value.trim().toLowerCase();
        state.draft.query = searchInput.value;
        activeFocusIndex = -1;

        if (q.length < 2) {
          currentSuggestions = [];
          acList.style.display = "none";
          acList.innerHTML = "";
          return;
        }

        currentSuggestions = medicines.filter(
          (m) =>
            m.brandName.toLowerCase().includes(q) ||
            m.genericName.toLowerCase().includes(q)
        );

        if (currentSuggestions.length === 0) {
          acList.innerHTML = `<div class="autocomplete-item disabled"><span>No matching medicine found for "${escapeHTML(q)}"</span></div>`;
          acList.style.display = "block";
          return;
        }

        acList.innerHTML = currentSuggestions
          .map((m, idx) => {
            const validBatches = calc.getValidBatchesFEFO(m);
            const validStock = validBatches.reduce((s, b) => s + getRemainingBatchQty(m.id, b.batchId), 0);
            const nearestExp = validBatches[0] ? validBatches[0].expiryDate : "No valid batch";
            const disabledClass = validStock <= 0 ? "disabled" : "";
            return `
              <div class="autocomplete-item ${disabledClass}" data-idx="${idx}">
                <div>
                  <strong>${escapeHTML(m.brandName)}</strong> <small>(${escapeHTML(m.genericName)})</small><br/>
                  <small style="color:var(--text-muted);">${escapeHTML(m.strength)} · ${escapeHTML(m.form)} · MRP ${formatCurrency(m.mrp)}</small>
                </div>
                <div style="text-align:right;">
                  <span class="badge ${validStock > 0 ? "badge-teal" : "badge-red"}">${validStock} avail</span><br/>
                  <small style="color:var(--text-light);">Exp: ${escapeHTML(nearestExp)}</small>
                </div>
              </div>
            `;
          })
          .join("");
        acList.style.display = "block";

        acList.querySelectorAll(".autocomplete-item[data-idx]").forEach((el) => {
          el.addEventListener("mousedown", (e) => {
            e.preventDefault();
            const med = currentSuggestions[Number(el.dataset.idx)];
            if (med) selectMedicineForDraft(med);
          });
        });
      }

      function highlightSuggestion() {
        const items = acList.querySelectorAll(".autocomplete-item[data-idx]");
        items.forEach((el, i) => {
          el.classList.toggle("active", i === activeFocusIndex);
        });
        if (items[activeFocusIndex]) {
          items[activeFocusIndex].scrollIntoView({ block: "nearest" });
        }
      }

      searchInput.addEventListener("input", updateSuggestions);
      searchInput.addEventListener("keydown", (e) => {
        if (acList.style.display !== "block" || currentSuggestions.length === 0) return;
        if (e.key === "ArrowDown") {
          e.preventDefault();
          activeFocusIndex = (activeFocusIndex + 1) % currentSuggestions.length;
          highlightSuggestion();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          activeFocusIndex =
            (activeFocusIndex - 1 + currentSuggestions.length) % currentSuggestions.length;
          highlightSuggestion();
        } else if (e.key === "Enter") {
          e.preventDefault();
          const chosen = currentSuggestions[activeFocusIndex >= 0 ? activeFocusIndex : 0];
          if (chosen) selectMedicineForDraft(chosen);
        } else if (e.key === "Escape") {
          acList.style.display = "none";
        }
      });

      searchInput.addEventListener("blur", () => {
        setTimeout(() => {
          if (acList) acList.style.display = "none";
        }, 160);
      });

      const batchSelect = container.querySelector("#draft-batch");
      if (batchSelect) {
        batchSelect.addEventListener("change", () => {
          state.draft.batchId = batchSelect.value;
          renderView();
        });
      }

      const qtyInput = container.querySelector("#draft-qty");
      if (qtyInput) {
        qtyInput.addEventListener("input", () => {
          state.draft.qty = Number(qtyInput.value);
        });
      }

      const discInput = container.querySelector("#draft-discount");
      if (discInput) {
        discInput.addEventListener("input", () => {
          state.draft.discountPct = Number(discInput.value);
        });
      }

      // Add Medicine button
      const addBtn = container.querySelector("#btn-add-medicine");
      if (addBtn) {
        addBtn.addEventListener("click", () => {
          if (!selectedMed || !selectedBatch) {
            app.toast("Please search and select a valid medicine batch first.", "error");
            return;
          }
          if (calc.daysUntilExpiry(selectedBatch.expiryDate) < 0) {
            app.toast("Expired stock cannot be sold.", "error");
            return;
          }
          const qty = Math.floor(Number(qtyInput.value));
          const discountPct = Number(discInput.value) || 0;
          const remaining = getRemainingBatchQty(selectedMed.id, selectedBatch.batchId);

          if (!Number.isFinite(qty) || qty <= 0) {
            app.toast("Quantity must be at least 1.", "error");
            return;
          }
          if (qty > remaining) {
            app.toast(
              `Cannot bill ${qty} units. Only ${remaining} valid units remaining in batch ${selectedBatch.batchNumber}.`,
              "error"
            );
            return;
          }
          if (discountPct < 0 || discountPct > 100) {
            app.toast("Discount must be between 0% and 100%.", "error");
            return;
          }

          const existingIdx = state.billItems.findIndex(
            (it) => it.medicineId === selectedMed.id && it.batchId === selectedBatch.batchId
          );
          if (existingIdx >= 0) {
            state.billItems[existingIdx].qty += qty;
            state.billItems[existingIdx].discountPct = discountPct;
          } else {
            state.billItems.push({
              medicineId: selectedMed.id,
              brandName: selectedMed.brandName,
              genericName: selectedMed.genericName,
              strength: selectedMed.strength,
              form: selectedMed.form,
              batchId: selectedBatch.batchId,
              batchNumber: selectedBatch.batchNumber,
              expiryDate: selectedBatch.expiryDate,
              qty,
              mrp: selectedMed.mrp,
              discountPct,
              gstPct: selectedMed.gstPct,
            });
          }

          resetDraft();
          renderView();
          app.toast(`Added ${selectedMed.brandName} (${selectedMed.strength}) to bill.`, "success");
        });
      }

      // Remove Medicine buttons
      container.querySelectorAll(".btn-remove-line").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.index);
          state.billItems.splice(idx, 1);
          renderView();
        });
      });

      // Payment method
      const paySelect = container.querySelector("#bill-payment-method");
      paySelect.addEventListener("change", () => {
        state.paymentMethod = paySelect.value;
      });

      // Generate Bill & Confirm Payment
      const genBtn = container.querySelector("#btn-generate-bill");
      genBtn.addEventListener("click", () => {
        if (state.blockedPrescriptionReason) {
          app.toast(state.blockedPrescriptionReason, "error");
          return;
        }
        const p = state.patient;
        if (!p.patientName.trim() || !p.patientId.trim() || !p.age || !p.doctorName.trim() || !p.prescriptionDate) {
          app.toast("Please fill in all required patient and doctor details.", "error");
          return;
        }
        if (state.billItems.length === 0) {
          app.toast("Add at least one medicine before generating a bill.", "error");
          return;
        }

        const currentTotals = calc.calculateBillTotals(state.billItems);
        app.confirmDialog({
          title: "Confirm Payment & Deduct Stock",
          message: `Confirm ${state.paymentMethod} payment of ${formatCurrency(currentTotals.grandTotal)} for ${p.patientName} (${p.patientId})? Stock will be deducted immediately.`,
          confirmText: "Confirm & Generate Bill",
          onConfirm: () => {
            try {
              const enrichedItems = state.billItems.map((it) => ({
                ...it,
                ...calc.calculateLineItem(it),
              }));
              const res = storage.commitBillTransaction({
                transactionId: state.transactionId,
                patient: { ...state.patient },
                items: enrichedItems,
                totals: currentTotals,
                paymentMethod: state.paymentMethod,
                staffName: session ? session.displayName : "Pharmacy Staff",
                linkedPrescriptionId: state.linkedPrescriptionId,
              });

              if (res.duplicate) {
                app.toast("This transaction was already processed. Opening existing bill.", "warning");
              } else {
                app.toast(`Bill ${res.bill.billNumber} confirmed and stock updated!`, "success");
              }

              const completedBill = res.bill;
              resetAll(todayISO);
              state.lastCompletedBill = completedBill;
              renderView();
              receipt.openReceiptModal(completedBill);
            } catch (err) {
              app.toast(err.message || "Could not complete billing.", "error");
            }
          },
        });
      });
    }

    renderView();
  }

  global.MediSphere = global.MediSphere || {};
  global.MediSphere.views = global.MediSphere.views || {};
  global.MediSphere.views.billing = { render };
})(typeof window !== "undefined" ? window : globalThis);
