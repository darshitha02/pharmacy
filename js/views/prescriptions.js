(function (global) {
  "use strict";

  /**
   * Compress uploaded/captured paper prescription image on a canvas before storing in localStorage.
   */
  function compressImageFile(file, maxWidth = 1000, quality = 0.65) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read image file."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Invalid image format."));
        img.onload = () => {
          const scale = Math.min(1, maxWidth / (img.width || maxWidth));
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve(dataUrl);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function render(container) {
    const { storage, app } = global.MediSphere;
    const { escapeHTML, formatDateISO, uid } = storage;

    let photoDataUrl = "";
    let statusFilter = "ALL";
    let searchTerm = "";
    let draftItems = [
      {
        medicineName: "",
        strength: "",
        dosage: "",
        frequency: "",
        duration: "",
        quantity: 1,
        unclear: false,
      },
    ];

    function draw() {
      const prescriptions = storage.getPrescriptions();
      const q = searchTerm.trim().toLowerCase();
      const filtered = prescriptions.filter((rx) => {
        if (statusFilter !== "ALL" && rx.status !== statusFilter) return false;
        if (!q) return true;
        return (
          rx.patientName.toLowerCase().includes(q) ||
          rx.patientId.toLowerCase().includes(q) ||
          rx.doctorName.toLowerCase().includes(q)
        );
      });

      container.innerHTML = `
        <div class="page-header">
          <div>
            <h2>Paper Prescriptions Record</h2>
            <p>Pharmacy-side log of paper prescriptions. Staff manually enter all medicine details; unclear items marked "Check with doctor" block billing until resolved.</p>
          </div>
        </div>

        <div class="rx-split-layout" style="margin-bottom:22px;">
          <div class="card">
            <h3 class="card-title">Paper Prescription Photo (Compressed Before Save)</h3>
            <div class="rx-photo-box" id="rx-photo-preview">
              ${
                photoDataUrl
                  ? `<img src="${photoDataUrl}" alt="Uploaded paper prescription" />`
                  : `<div>
                      <strong>No paper prescription photo attached</strong><br/>
                      <small>Upload a photo or capture from camera to view it side-by-side while typing.</small>
                    </div>`
              }
            </div>
            <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap;">
              <label class="btn btn-outline" style="cursor:pointer;">
                Upload / Take Photo
                <input type="file" id="rx-photo-input" accept="image/*" capture="environment" hidden />
              </label>
              ${
                photoDataUrl
                  ? `<button type="button" class="btn btn-danger" id="rx-remove-photo">Remove Photo</button>`
                  : ""
              }
            </div>
          </div>

          <div class="card">
            <h3 class="card-title">Manual Paper Prescription Entry</h3>
            <form id="rx-entry-form">
              <div class="form-grid">
                <div class="field">
                  <label for="rx-pt-name">Patient Name *</label>
                  <input id="rx-pt-name" required placeholder="Full name" />
                </div>
                <div class="field">
                  <label for="rx-pt-id">Patient ID *</label>
                  <input id="rx-pt-id" required placeholder="PAT-2026-..." />
                </div>
                <div class="field">
                  <label for="rx-pt-age">Age *</label>
                  <input id="rx-pt-age" type="number" min="0" max="130" required placeholder="Years" />
                </div>
                <div class="field">
                  <label for="rx-pt-gender">Gender *</label>
                  <select id="rx-pt-gender">
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div class="field">
                  <label for="rx-doc-name">Doctor's Name *</label>
                  <input id="rx-doc-name" required placeholder="Dr. ..." />
                </div>
                <div class="field">
                  <label for="rx-date">Prescription Date *</label>
                  <input id="rx-date" type="date" required value="${formatDateISO(new Date())}" />
                </div>
              </div>

              <div style="margin:8px 0 10px;display:flex;justify-content:space-between;align-items:center;">
                <strong style="font-size:0.88rem;">Prescribed Medicines (Type Manually)</strong>
                <button type="button" class="btn btn-outline btn-sm" id="rx-add-row">+ Add Row</button>
              </div>

              <div id="rx-rows-wrap" style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px;">
                ${draftItems
                  .map(
                    (it, idx) => `
                  <div style="border:1px solid var(--border);border-radius:8px;padding:10px;background:var(--bg-subtle);">
                    <div class="form-grid">
                      <div class="field" style="margin-bottom:6px;">
                        <label>Medicine Name *</label>
                        <input class="rx-med-name" data-idx="${idx}" required value="${escapeHTML(it.medicineName)}" placeholder="e.g. Paracetamol" />
                      </div>
                      <div class="field" style="margin-bottom:6px;">
                        <label>Strength *</label>
                        <input class="rx-strength" data-idx="${idx}" required value="${escapeHTML(it.strength)}" placeholder="e.g. 500 mg" />
                      </div>
                      <div class="field" style="margin-bottom:6px;">
                        <label>Dosage</label>
                        <input class="rx-dosage" data-idx="${idx}" value="${escapeHTML(it.dosage)}" placeholder="e.g. 1 tab" />
                      </div>
                      <div class="field" style="margin-bottom:6px;">
                        <label>Frequency</label>
                        <input class="rx-freq" data-idx="${idx}" value="${escapeHTML(it.frequency)}" placeholder="e.g. TID" />
                      </div>
                      <div class="field" style="margin-bottom:6px;">
                        <label>Duration</label>
                        <input class="rx-dur" data-idx="${idx}" value="${escapeHTML(it.duration)}" placeholder="e.g. 5 days" />
                      </div>
                      <div class="field" style="margin-bottom:6px;">
                        <label>Qty *</label>
                        <input class="rx-qty" data-idx="${idx}" type="number" min="1" required value="${it.quantity}" />
                      </div>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
                      <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.82rem;color:#9a3412;font-weight:600;cursor:pointer;">
                        <input type="checkbox" class="rx-unclear" data-idx="${idx}" ${it.unclear ? "checked" : ""} />
                        Unclear detail — Check with doctor (blocks billing)
                      </label>
                      ${
                        draftItems.length > 1
                          ? `<button type="button" class="btn btn-danger btn-sm rx-del-row" data-idx="${idx}">Remove</button>`
                          : ""
                      }
                    </div>
                  </div>
                `
                  )
                  .join("")}
              </div>

              <div class="field">
                <label for="rx-clarify-note">Clarification / Pharmacist Note</label>
                <input id="rx-clarify-note" placeholder="Optional note if any item needs doctor clarification..." />
              </div>

              <button type="submit" class="btn btn-primary">Save Paper Prescription Record</button>
            </form>
          </div>
        </div>

        <div class="card">
          <div class="card-title">Stored Paper Prescriptions (${prescriptions.length})</div>
          <div class="toolbar">
            <input type="search" id="rx-search" value="${escapeHTML(searchTerm)}" placeholder="Search by patient name, Patient ID, or doctor..." />
            <select id="rx-status-filter" aria-label="Filter by prescription status">
              <option value="ALL" ${statusFilter === "ALL" ? "selected" : ""}>All Statuses</option>
              <option value="Pending" ${statusFilter === "Pending" ? "selected" : ""}>Pending</option>
              <option value="Partly Dispensed" ${statusFilter === "Partly Dispensed" ? "selected" : ""}>Partly Dispensed</option>
              <option value="Dispensed" ${statusFilter === "Dispensed" ? "selected" : ""}>Dispensed</option>
            </select>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Doctor &amp; Date</th>
                  <th>Prescribed Medicines</th>
                  <th>Photo</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${
                  filtered.length === 0
                    ? `<tr><td colspan="6" style="text-align:center;color:var(--text-light);">No prescriptions match your filter.</td></tr>`
                    : filtered
                        .map((rx) => {
                          const statusBadge =
                            rx.status === "Dispensed"
                              ? "badge-green"
                              : rx.status === "Partly Dispensed"
                              ? "badge-blue"
                              : "badge-yellow";
                          return `
                      <tr>
                        <td>
                          <strong>${escapeHTML(rx.patientName)}</strong><br/>
                          <small>${escapeHTML(rx.patientId)} · ${rx.age}y ${escapeHTML(rx.gender)}</small>
                        </td>
                        <td>${escapeHTML(rx.doctorName)}<br/><small>${escapeHTML(rx.prescriptionDate)}</small></td>
                        <td>
                          ${(rx.items || [])
                            .map(
                              (it) =>
                                `<div style="margin-bottom:3px;">
                                  <strong>${escapeHTML(it.medicineName)}</strong> ${escapeHTML(it.strength)}
                                  <small>(${escapeHTML(it.dosage)} ${escapeHTML(it.frequency)} · Qty ${it.quantity})</small>
                                  ${it.unclear ? `<span class="badge badge-red">Unclear</span>` : ""}
                                </div>`
                            )
                            .join("")}
                          ${
                            rx.checkWithDoctor && rx.clarificationNote
                              ? `<small style="color:var(--danger);">${escapeHTML(rx.clarificationNote)}</small>`
                              : ""
                          }
                        </td>
                        <td>
                          ${
                            rx.photoDataUrl
                              ? `<button type="button" class="btn btn-outline btn-sm rx-view-photo" data-id="${escapeHTML(rx.id)}">View Photo</button>`
                              : `<span style="color:var(--text-light);">None</span>`
                          }
                        </td>
                        <td>
                          <span class="badge ${statusBadge}">${escapeHTML(rx.status)}</span>
                          ${
                            rx.checkWithDoctor
                              ? `<br/><span class="badge badge-red" style="margin-top:4px;">Check with doctor</span>`
                              : ""
                          }
                        </td>
                        <td>
                          <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            ${
                              rx.checkWithDoctor
                                ? `<button type="button" class="btn btn-outline btn-sm rx-resolve" data-id="${escapeHTML(rx.id)}">Mark Clarified</button>`
                                : rx.status !== "Dispensed"
                                ? `<button type="button" class="btn btn-primary btn-sm rx-send-bill" data-id="${escapeHTML(rx.id)}">Bill Now</button>`
                                : ""
                            }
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

      // Bind photo upload with canvas compression
      const photoInput = container.querySelector("#rx-photo-input");
      photoInput.addEventListener("change", async () => {
        const file = photoInput.files?.[0];
        if (!file) return;
        try {
          photoDataUrl = await compressImageFile(file);
          app.toast("Paper prescription image compressed and attached.", "success");
          draw();
        } catch (err) {
          app.toast(err.message, "error");
        }
      });

      const removePhotoBtn = container.querySelector("#rx-remove-photo");
      if (removePhotoBtn) {
        removePhotoBtn.addEventListener("click", () => {
          photoDataUrl = "";
          draw();
        });
      }

      // Bind draft row inputs
      const syncDraftRow = (selector, prop, isNum = false, isCheck = false) => {
        container.querySelectorAll(selector).forEach((el) => {
          el.addEventListener(isCheck ? "change" : "input", () => {
            const idx = Number(el.dataset.idx);
            if (!draftItems[idx]) return;
            draftItems[idx][prop] = isCheck
              ? el.checked
              : isNum
              ? Math.max(1, Number(el.value))
              : el.value;
          });
        });
      };
      syncDraftRow(".rx-med-name", "medicineName");
      syncDraftRow(".rx-strength", "strength");
      syncDraftRow(".rx-dosage", "dosage");
      syncDraftRow(".rx-freq", "frequency");
      syncDraftRow(".rx-dur", "duration");
      syncDraftRow(".rx-qty", "quantity", true);
      syncDraftRow(".rx-unclear", "unclear", false, true);

      container.querySelector("#rx-add-row").addEventListener("click", () => {
        draftItems.push({
          medicineName: "",
          strength: "",
          dosage: "",
          frequency: "",
          duration: "",
          quantity: 1,
          unclear: false,
        });
        draw();
      });

      container.querySelectorAll(".rx-del-row").forEach((btn) => {
        btn.addEventListener("click", () => {
          draftItems.splice(Number(btn.dataset.idx), 1);
          draw();
        });
      });

      container.querySelector("#rx-entry-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const hasUnclear = draftItems.some((it) => it.unclear);
        const note = container.querySelector("#rx-clarify-note").value.trim();

        const record = {
          id: uid("rx"),
          patientName: container.querySelector("#rx-pt-name").value.trim(),
          patientId: container.querySelector("#rx-pt-id").value.trim(),
          age: Number(container.querySelector("#rx-pt-age").value),
          gender: container.querySelector("#rx-pt-gender").value,
          doctorName: container.querySelector("#rx-doc-name").value.trim(),
          prescriptionDate: container.querySelector("#rx-date").value,
          status: "Pending",
          checkWithDoctor: hasUnclear,
          clarificationNote: hasUnclear
            ? note || "Marked as unclear — verify with doctor before billing."
            : note,
          photoDataUrl,
          items: draftItems.map((it) => ({ ...it })),
          createdAt: new Date().toISOString(),
        };

        const all = storage.getPrescriptions();
        all.unshift(record);
        storage.savePrescriptions(all);

        photoDataUrl = "";
        draftItems = [
          {
            medicineName: "",
            strength: "",
            dosage: "",
            frequency: "",
            duration: "",
            quantity: 1,
            unclear: false,
          },
        ];
        app.toast(
          hasUnclear
            ? "Saved prescription (flagged 'Check with doctor' — billing blocked until resolved)."
            : "Paper prescription record saved.",
          hasUnclear ? "warning" : "success"
        );
        draw();
      });

      // Filters & Table Actions
      const searchEl = container.querySelector("#rx-search");
      searchEl.addEventListener("input", () => {
        searchTerm = searchEl.value;
        draw();
        const next = container.querySelector("#rx-search");
        if (next) {
          next.focus();
          next.setSelectionRange(searchTerm.length, searchTerm.length);
        }
      });

      container.querySelector("#rx-status-filter").addEventListener("change", (e) => {
        statusFilter = e.target.value;
        draw();
      });

      container.querySelectorAll(".rx-resolve").forEach((btn) => {
        btn.addEventListener("click", () => {
          app.confirmDialog({
            title: "Resolve Doctor Clarification",
            message: "Confirm that the doctor has clarified the unclear medicine details and this prescription is safe for billing?",
            confirmText: "Mark Clarified",
            onConfirm: () => {
              const all = storage.getPrescriptions();
              const rx = all.find((r) => r.id === btn.dataset.id);
              if (rx) {
                rx.checkWithDoctor = false;
                rx.items.forEach((it) => {
                  it.unclear = false;
                });
                storage.savePrescriptions(all);
                app.toast("Prescription clarified and unblocked for billing.", "success");
                draw();
              }
            },
          });
        });
      });

      container.querySelectorAll(".rx-send-bill").forEach((btn) => {
        btn.addEventListener("click", () => {
          app.navigate("billing", { rxId: btn.dataset.id });
        });
      });

      container.querySelectorAll(".rx-view-photo").forEach((btn) => {
        btn.addEventListener("click", () => {
          const rx = prescriptions.find((r) => r.id === btn.dataset.id);
          if (!rx || !rx.photoDataUrl) return;
          const modal = document.createElement("div");
          modal.className = "modal-backdrop";
          modal.innerHTML = `
            <div class="modal-card" role="dialog" aria-modal="true" aria-label="Prescription Photo">
              <div class="modal-header">
                <h3>Paper Prescription — ${escapeHTML(rx.patientName)} (${escapeHTML(rx.patientId)})</h3>
                <button type="button" class="btn btn-outline btn-sm" id="close-rx-photo">Close</button>
              </div>
              <div class="rx-photo-box">
                <img src="${rx.photoDataUrl}" alt="Paper prescription photo" />
              </div>
            </div>
          `;
          modal.querySelector("#close-rx-photo").addEventListener("click", () => modal.remove());
          modal.addEventListener("click", (e) => {
            if (e.target === modal) modal.remove();
          });
          document.body.appendChild(modal);
        });
      });
    }

    draw();
  }

  global.MediSphere = global.MediSphere || {};
  global.MediSphere.views = global.MediSphere.views || {};
  global.MediSphere.views.prescriptions = { render };
})(typeof window !== "undefined" ? window : globalThis);
