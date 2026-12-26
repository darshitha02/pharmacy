(function (global) {
  "use strict";

  const FORMS = ["Tablet", "Capsule", "Syrup", "Injection", "Ointment", "Drops", "Inhaler"];

  function render(container, params) {
    const { storage, calc, app } = global.MediSphere;
    const { escapeHTML, formatCurrency, uid } = storage;

    let searchTerm = "";
    let formFilter = "ALL";

    function openMedicineModal(existingMed) {
      const isEdit = Boolean(existingMed);
      const modal = document.createElement("div");
      modal.className = "modal-backdrop";

      const m = existingMed || {
        brandName: "",
        genericName: "",
        strength: "",
        form: "Tablet",
        purchasePrice: "",
        mrp: "",
        gstPct: 12,
        supplier: "",
        reorderLevel: 30,
        batchNumber: "",
        expiryDate: "",
        qty: 50,
      };

      modal.innerHTML = `
        <div class="modal-card" role="dialog" aria-modal="true" aria-label="${isEdit ? "Edit Medicine" : "Add New Medicine"}">
          <div class="modal-header">
            <h3>${isEdit ? `Edit Medicine — ${escapeHTML(m.brandName)}` : "Add New Medicine"}</h3>
            <button type="button" class="btn btn-outline btn-sm" id="med-modal-close">Close</button>
          </div>
          <form id="med-form">
            <div class="form-grid-2">
              <div class="field">
                <label for="m-brand">Brand Name *</label>
                <input id="m-brand" required value="${escapeHTML(m.brandName)}" placeholder="e.g. ParaRelief 500" />
              </div>
              <div class="field">
                <label for="m-generic">Generic Name *</label>
                <input id="m-generic" required value="${escapeHTML(m.genericName)}" placeholder="e.g. Paracetamol" />
              </div>
              <div class="field">
                <label for="m-strength">Strength *</label>
                <input id="m-strength" required value="${escapeHTML(m.strength)}" placeholder="e.g. 500 mg" />
              </div>
              <div class="field">
                <label for="m-form">Form *</label>
                <select id="m-form">
                  ${FORMS.map((f) => `<option value="${f}" ${m.form === f ? "selected" : ""}>${f}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label for="m-purchase">Purchase Price (₹) *</label>
                <input id="m-purchase" type="number" step="0.01" min="0" required value="${escapeHTML(m.purchasePrice)}" />
              </div>
              <div class="field">
                <label for="m-mrp">MRP (GST-Inclusive ₹) *</label>
                <input id="m-mrp" type="number" step="0.01" min="0.01" required value="${escapeHTML(m.mrp)}" />
              </div>
              <div class="field">
                <label for="m-gst">GST Percentage (%) *</label>
                <select id="m-gst">
                  ${[0, 5, 12, 18].map((g) => `<option value="${g}" ${Number(m.gstPct) === g ? "selected" : ""}>${g}%</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label for="m-reorder">Reorder Level *</label>
                <input id="m-reorder" type="number" min="1" required value="${escapeHTML(m.reorderLevel)}" />
              </div>
              <div class="field" style="grid-column:span 2;">
                <label for="m-supplier">Supplier *</label>
                <input id="m-supplier" required value="${escapeHTML(m.supplier)}" placeholder="e.g. HealCore Pharma Ltd." />
              </div>
              ${
                !isEdit
                  ? `
                <div class="field">
                  <label for="m-batch">Initial Batch Number *</label>
                  <input id="m-batch" required value="${escapeHTML(m.batchNumber)}" placeholder="e.g. BN-2601" />
                </div>
                <div class="field">
                  <label for="m-expiry">Expiry Date *</label>
                  <input id="m-expiry" type="date" required value="${escapeHTML(m.expiryDate)}" />
                </div>
                <div class="field">
                  <label for="m-qty">Initial Quantity *</label>
                  <input id="m-qty" type="number" min="0" required value="${escapeHTML(m.qty)}" />
                </div>
              `
                  : ""
              }
            </div>
            <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:12px;">
              <button type="button" class="btn btn-outline" id="med-modal-cancel">Cancel</button>
              <button type="submit" class="btn btn-primary">${isEdit ? "Save Changes" : "Add Medicine"}</button>
            </div>
          </form>
        </div>
      `;

      const close = () => modal.remove();
      modal.querySelector("#med-modal-close").addEventListener("click", close);
      modal.querySelector("#med-modal-cancel").addEventListener("click", close);
      modal.addEventListener("click", (e) => {
        if (e.target === modal) close();
      });

      modal.querySelector("#med-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const medicines = storage.getMedicines();
        const payload = {
          brandName: modal.querySelector("#m-brand").value.trim(),
          genericName: modal.querySelector("#m-generic").value.trim(),
          strength: modal.querySelector("#m-strength").value.trim(),
          form: modal.querySelector("#m-form").value,
          purchasePrice: Number(modal.querySelector("#m-purchase").value),
          mrp: Number(modal.querySelector("#m-mrp").value),
          gstPct: Number(modal.querySelector("#m-gst").value),
          reorderLevel: Number(modal.querySelector("#m-reorder").value),
          supplier: modal.querySelector("#m-supplier").value.trim(),
        };

        if (isEdit) {
          const target = medicines.find((x) => x.id === existingMed.id);
          if (target) {
            Object.assign(target, payload);
            storage.saveMedicines(medicines);
            app.toast(`Updated ${payload.brandName}.`, "success");
          }
        } else {
          const newMed = {
            id: uid("med"),
            ...payload,
            batches: [
              {
                batchId: uid("b"),
                batchNumber: modal.querySelector("#m-batch").value.trim(),
                expiryDate: modal.querySelector("#m-expiry").value,
                qty: Math.max(0, Math.floor(Number(modal.querySelector("#m-qty").value))),
              },
            ],
          };
          medicines.unshift(newMed);
          storage.saveMedicines(medicines);
          app.toast(`Added ${newMed.brandName} to pharmacy stock.`, "success");
        }
        close();
        draw();
      });

      document.body.appendChild(modal);
    }

    function openBatchesModal(medicineId) {
      const modal = document.createElement("div");
      modal.className = "modal-backdrop";

      function renderModalContent() {
        const medicines = storage.getMedicines();
        const med = medicines.find((x) => x.id === medicineId);
        if (!med) {
          modal.remove();
          return;
        }

        const batchesHtml = (med.batches || [])
          .slice()
          .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
          .map((b) => {
            const st = calc.getExpiryStatus(b.expiryDate);
            const badgeClass =
              st.bucket === "expired"
                ? "badge-red"
                : st.bucket === "30"
                ? "badge-orange"
                : st.bucket === "60" || st.bucket === "90"
                ? "badge-yellow"
                : "badge-green";
            return `
              <tr>
                <td><strong>${escapeHTML(b.batchNumber)}</strong></td>
                <td>${escapeHTML(b.expiryDate)}</td>
                <td><span class="badge ${badgeClass}">${escapeHTML(st.label)}</span></td>
                <td>
                  <input type="number" min="0" class="batch-qty-input" data-batch-id="${escapeHTML(b.batchId)}" value="${b.qty}" style="width:90px;padding:6px 8px;border:1px solid var(--border-strong);border-radius:6px;" />
                </td>
                <td>
                  <button type="button" class="btn btn-outline btn-sm save-batch-qty" data-batch-id="${escapeHTML(b.batchId)}">Update Qty</button>
                </td>
              </tr>
            `;
          })
          .join("");

        modal.innerHTML = `
          <div class="modal-card" role="dialog" aria-modal="true" aria-label="Manage Batches">
            <div class="modal-header">
              <h3>Batches — ${escapeHTML(med.brandName)} (${escapeHTML(med.strength)})</h3>
              <button type="button" class="btn btn-outline btn-sm" id="close-batch-modal">Close</button>
            </div>

            <div class="table-wrap" style="margin-bottom:18px;">
              <table>
                <thead>
                  <tr>
                    <th>Batch No.</th>
                    <th>Expiry Date</th>
                    <th>Status</th>
                    <th>Available Qty</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>${batchesHtml}</tbody>
              </table>
            </div>

            <div style="border-top:1px solid var(--border);padding-top:14px;">
              <h4 style="margin:0 0 10px;">Add New Batch</h4>
              <form id="add-batch-form" class="form-grid">
                <div class="field">
                  <label for="nb-number">Batch Number *</label>
                  <input id="nb-number" required placeholder="e.g. BN-2612" />
                </div>
                <div class="field">
                  <label for="nb-expiry">Expiry Date *</label>
                  <input id="nb-expiry" type="date" required />
                </div>
                <div class="field">
                  <label for="nb-qty">Quantity *</label>
                  <input id="nb-qty" type="number" min="1" required value="50" />
                </div>
                <div style="grid-column:span 3;display:flex;justify-content:flex-end;">
                  <button type="submit" class="btn btn-teal">+ Add Batch</button>
                </div>
              </form>
            </div>
          </div>
        `;

        modal.querySelector("#close-batch-modal").addEventListener("click", () => {
          modal.remove();
          draw();
        });

        modal.querySelectorAll(".save-batch-qty").forEach((btn) => {
          btn.addEventListener("click", () => {
            const input = modal.querySelector(`.batch-qty-input[data-batch-id="${btn.dataset.batchId}"]`);
            const nextQty = Math.max(0, Math.floor(Number(input.value)));
            const all = storage.getMedicines();
            const targetMed = all.find((x) => x.id === medicineId);
            const targetBatch = targetMed?.batches.find((b) => b.batchId === btn.dataset.batchId);
            if (targetBatch) {
              targetBatch.qty = nextQty;
              storage.saveMedicines(all);
              app.toast(`Updated batch ${targetBatch.batchNumber} quantity to ${nextQty}.`, "success");
              renderModalContent();
            }
          });
        });

        modal.querySelector("#add-batch-form").addEventListener("submit", (e) => {
          e.preventDefault();
          const all = storage.getMedicines();
          const targetMed = all.find((x) => x.id === medicineId);
          if (!targetMed) return;
          const batchNumber = modal.querySelector("#nb-number").value.trim();
          const expiryDate = modal.querySelector("#nb-expiry").value;
          const qty = Math.max(1, Math.floor(Number(modal.querySelector("#nb-qty").value)));
          targetMed.batches.push({
            batchId: uid("b"),
            batchNumber,
            expiryDate,
            qty,
          });
          storage.saveMedicines(all);
          app.toast(`Added batch ${batchNumber} (${qty} units).`, "success");
          renderModalContent();
        });
      }

      modal.addEventListener("click", (e) => {
        if (e.target === modal) {
          modal.remove();
          draw();
        }
      });

      renderModalContent();
      document.body.appendChild(modal);
    }

    function draw() {
      const medicines = storage.getMedicines();
      const q = searchTerm.trim().toLowerCase();
      const filtered = medicines.filter((m) => {
        if (formFilter !== "ALL" && m.form !== formFilter) return false;
        if (!q) return true;
        return (
          m.brandName.toLowerCase().includes(q) ||
          m.genericName.toLowerCase().includes(q) ||
          m.supplier.toLowerCase().includes(q) ||
          (m.batches || []).some((b) => b.batchNumber.toLowerCase().includes(q))
        );
      });

      container.innerHTML = `
        <div class="page-header">
          <div>
            <h2>Stock Details &amp; Medicine Catalog</h2>
            <p>Manage brand/generic medicines, multi-batch stock quantities, suppliers, and reorder levels.</p>
          </div>
          <button type="button" class="btn btn-primary" id="stock-add-med-btn">+ Add Medicine</button>
        </div>

        <div class="card">
          <div class="toolbar">
            <input type="search" id="stock-search" value="${escapeHTML(searchTerm)}" placeholder="Search by brand name, generic name, batch number, or supplier..." />
            <select id="stock-form-filter" aria-label="Filter by medicine form">
              <option value="ALL" ${formFilter === "ALL" ? "selected" : ""}>All Forms</option>
              ${FORMS.map((f) => `<option value="${f}" ${formFilter === f ? "selected" : ""}>${f}</option>`).join("")}
            </select>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Brand &amp; Generic</th>
                  <th>Strength / Form</th>
                  <th>Primary Valid Batch &amp; Exp</th>
                  <th>Valid Stock</th>
                  <th>Purchase / MRP</th>
                  <th>GST</th>
                  <th>Supplier</th>
                  <th>Reorder</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${
                  filtered.length === 0
                    ? `<tr><td colspan="9" style="text-align:center;color:var(--text-light);">No medicines match your filter.</td></tr>`
                    : filtered
                        .map((m) => {
                          const validBatches = calc.getValidBatchesFEFO(m);
                          const validStock = calc.getTotalValidStock(m);
                          const primaryBatch = validBatches[0] || (m.batches || [])[0];
                          const isLow = validStock < Number(m.reorderLevel || 0);
                          return `
                      <tr>
                        <td>
                          <strong>${escapeHTML(m.brandName)}</strong><br/>
                          <small style="color:var(--text-muted);">${escapeHTML(m.genericName)}</small>
                        </td>
                        <td>${escapeHTML(m.strength)}<br/><small>${escapeHTML(m.form)}</small></td>
                        <td>
                          ${
                            primaryBatch
                              ? `<strong>${escapeHTML(primaryBatch.batchNumber)}</strong><br/><small>Exp: ${escapeHTML(primaryBatch.expiryDate)} (${(m.batches || []).length} batch${(m.batches || []).length > 1 ? "es" : ""})</small>`
                              : "No batches"
                          }
                        </td>
                        <td>
                          <span class="badge ${validStock === 0 ? "badge-red" : isLow ? "badge-orange" : "badge-teal"}">${validStock} units</span>
                        </td>
                        <td>${formatCurrency(m.purchasePrice)} / <strong>${formatCurrency(m.mrp)}</strong></td>
                        <td>${m.gstPct}%</td>
                        <td>${escapeHTML(m.supplier)}</td>
                        <td>${m.reorderLevel}</td>
                        <td>
                          <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" class="btn btn-outline btn-sm btn-view-batches" data-id="${escapeHTML(m.id)}">Batches</button>
                            <button type="button" class="btn btn-outline btn-sm btn-edit-med" data-id="${escapeHTML(m.id)}">Edit</button>
                          </div>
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
      `;

      container.querySelector("#stock-add-med-btn").addEventListener("click", () => openMedicineModal(null));

      const searchEl = container.querySelector("#stock-search");
      searchEl.addEventListener("input", () => {
        searchTerm = searchEl.value;
        draw();
        const next = container.querySelector("#stock-search");
        if (next) {
          next.focus();
          next.setSelectionRange(searchTerm.length, searchTerm.length);
        }
      });

      const formEl = container.querySelector("#stock-form-filter");
      formEl.addEventListener("change", () => {
        formFilter = formEl.value;
        draw();
      });

      container.querySelectorAll(".btn-view-batches").forEach((btn) => {
        btn.addEventListener("click", () => openBatchesModal(btn.dataset.id));
      });

      container.querySelectorAll(".btn-edit-med").forEach((btn) => {
        btn.addEventListener("click", () => {
          const med = medicines.find((x) => x.id === btn.dataset.id);
          if (med) openMedicineModal(med);
        });
      });
    }

    draw();
    if (params && params.openAdd) {
      openMedicineModal(null);
    }
  }

  global.MediSphere = global.MediSphere || {};
  global.MediSphere.views = global.MediSphere.views || {};
  global.MediSphere.views.stock = { render };
})(typeof window !== "undefined" ? window : globalThis);
