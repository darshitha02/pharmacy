(function (global) {
  "use strict";

  function render(container) {
    const { storage, calc, app } = global.MediSphere;
    const { escapeHTML, uid } = storage;

    function openAddStockModal(med) {
      const modal = document.createElement("div");
      modal.className = "modal-backdrop";
      const validBatches = calc.getValidBatchesFEFO(med);

      modal.innerHTML = `
        <div class="modal-card narrow" role="dialog" aria-modal="true" aria-label="Add Stock">
          <div class="modal-header">
            <h3>Add Stock — ${escapeHTML(med.brandName)}</h3>
            <button type="button" class="btn btn-outline btn-sm" id="ls-close">Close</button>
          </div>
          <p style="font-size:0.86rem;color:var(--text-muted);margin-top:0;">
            ${escapeHTML(med.genericName)} · ${escapeHTML(med.strength)} · Supplier: <strong>${escapeHTML(med.supplier)}</strong>
          </p>
          <form id="ls-restock-form">
            <div class="field">
              <label for="ls-mode">Restock Method</label>
              <select id="ls-mode">
                <option value="new_batch">Add New Batch</option>
                ${
                  validBatches.length > 0
                    ? `<option value="existing_batch">Top-up Existing Valid Batch</option>`
                    : ""
                }
              </select>
            </div>

            <div id="ls-existing-wrap" style="display:none;">
              <div class="field">
                <label for="ls-existing-batch">Select Valid Batch</label>
                <select id="ls-existing-batch">
                  ${validBatches
                    .map(
                      (b) =>
                        `<option value="${escapeHTML(b.batchId)}">${escapeHTML(b.batchNumber)} (Exp ${escapeHTML(b.expiryDate)}, Current: ${b.qty})</option>`
                    )
                    .join("")}
                </select>
              </div>
            </div>

            <div id="ls-new-wrap">
              <div class="field">
                <label for="ls-batch-num">New Batch Number *</label>
                <input id="ls-batch-num" value="RS-${new Date().getFullYear().toString().slice(-2)}${String(Math.floor(Math.random() * 90 + 10))}" />
              </div>
              <div class="field">
                <label for="ls-expiry">Expiry Date *</label>
                <input id="ls-expiry" type="date" />
              </div>
            </div>

            <div class="field">
              <label for="ls-qty">Quantity to Add *</label>
              <input id="ls-qty" type="number" min="1" required value="50" />
            </div>

            <div style="display:flex;justify-content:flex-end;gap:8px;">
              <button type="button" class="btn btn-outline" id="ls-cancel">Cancel</button>
              <button type="submit" class="btn btn-teal">Add Stock</button>
            </div>
          </form>
        </div>
      `;

      const modeEl = modal.querySelector("#ls-mode");
      const newWrap = modal.querySelector("#ls-new-wrap");
      const existWrap = modal.querySelector("#ls-existing-wrap");
      const batchInput = modal.querySelector("#ls-batch-num");
      const expInput = modal.querySelector("#ls-expiry");

      const d = new Date();
      d.setFullYear(d.getFullYear() + 1);
      expInput.value = storage.formatDateISO(d);

      modeEl.addEventListener("change", () => {
        const isNew = modeEl.value === "new_batch";
        newWrap.style.display = isNew ? "block" : "none";
        existWrap.style.display = isNew ? "none" : "block";
        batchInput.required = isNew;
        expInput.required = isNew;
      });

      const close = () => modal.remove();
      modal.querySelector("#ls-close").addEventListener("click", close);
      modal.querySelector("#ls-cancel").addEventListener("click", close);
      modal.addEventListener("click", (e) => {
        if (e.target === modal) close();
      });

      modal.querySelector("#ls-restock-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const qty = Math.max(1, Math.floor(Number(modal.querySelector("#ls-qty").value)));
        const all = storage.getMedicines();
        const target = all.find((x) => x.id === med.id);
        if (!target) return;

        if (modeEl.value === "existing_batch") {
          const batchId = modal.querySelector("#ls-existing-batch").value;
          const b = target.batches.find((x) => x.batchId === batchId);
          if (b) b.qty += qty;
        } else {
          const batchNumber = batchInput.value.trim();
          const expiryDate = expInput.value;
          if (!batchNumber || !expiryDate) {
            app.toast("Batch number and expiry date are required.", "error");
            return;
          }
          target.batches.push({
            batchId: uid("b"),
            batchNumber,
            expiryDate,
            qty,
          });
        }

        storage.saveMedicines(all);
        app.toast(`Added ${qty} units to ${target.brandName}.`, "success");
        close();
        draw();
      });

      document.body.appendChild(modal);
    }

    function draw() {
      const medicines = storage.getMedicines();
      const lowList = medicines
        .map((m) => ({
          med: m,
          validStock: calc.getTotalValidStock(m),
        }))
        .filter((x) => x.validStock < Number(x.med.reorderLevel || 0))
        .sort((a, b) => a.validStock - b.validStock);

      container.innerHTML = `
        <div class="page-header">
          <div>
            <h2>Low Stock Management</h2>
            <p>Medicines whose valid non-expired stock is below their configured reorder level.</p>
          </div>
        </div>

        <div class="card">
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Medicine Name</th>
                  <th>Strength</th>
                  <th>Available Stock</th>
                  <th>Reorder Level</th>
                  <th>Supplier</th>
                  <th>Stock Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${
                  lowList.length === 0
                    ? `<tr><td colspan="7" style="text-align:center;color:var(--text-light);">All medicines are above reorder levels.</td></tr>`
                    : lowList
                        .map(({ med, validStock }) => {
                          const isOut = validStock === 0;
                          const isCritical = validStock > 0 && validStock <= Math.floor(med.reorderLevel * 0.4);
                          const badgeClass = isOut ? "badge-red" : isCritical ? "badge-orange" : "badge-yellow";
                          const statusLabel = isOut ? "Out of Stock" : isCritical ? "Critical Low" : "Low Stock";
                          return `
                      <tr>
                        <td><strong>${escapeHTML(med.brandName)}</strong><br/><small>${escapeHTML(med.genericName)}</small></td>
                        <td>${escapeHTML(med.strength)} (${escapeHTML(med.form)})</td>
                        <td><strong>${validStock}</strong></td>
                        <td>${med.reorderLevel}</td>
                        <td>${escapeHTML(med.supplier)}</td>
                        <td><span class="badge ${badgeClass}">${statusLabel}</span></td>
                        <td>
                          <button type="button" class="btn btn-teal btn-sm ls-add-stock" data-id="${escapeHTML(med.id)}">
                            + Add Stock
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
      `;

      container.querySelectorAll(".ls-add-stock").forEach((btn) => {
        btn.addEventListener("click", () => {
          const med = medicines.find((m) => m.id === btn.dataset.id);
          if (med) openAddStockModal(med);
        });
      });
    }

    draw();
  }

  global.MediSphere = global.MediSphere || {};
  global.MediSphere.views = global.MediSphere.views || {};
  global.MediSphere.views.lowstock = { render };
})(typeof window !== "undefined" ? window : globalThis);
