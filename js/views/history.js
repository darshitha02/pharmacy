(function (global) {
  "use strict";

  function render(container) {
    const { storage, receipt } = global.MediSphere;
    const { escapeHTML, formatCurrency, formatDateTime } = storage;

    let searchTerm = "";
    let payFilter = "ALL";

    function draw() {
      const bills = storage.getBills();
      const q = searchTerm.trim().toLowerCase();
      const filtered = bills.filter((b) => {
        if (payFilter !== "ALL" && b.paymentMethod !== payFilter) return false;
        if (!q) return true;
        return (
          b.billNumber.toLowerCase().includes(q) ||
          b.patientName.toLowerCase().includes(q) ||
          b.patientId.toLowerCase().includes(q) ||
          b.doctorName.toLowerCase().includes(q)
        );
      });

      container.innerHTML = `
        <div class="page-header">
          <div>
            <h2>Billing History</h2>
            <p>Search completed pharmacy invoices, inspect details, and reprint receipts.</p>
          </div>
        </div>

        <div class="card">
          <div class="toolbar">
            <input type="search" id="hist-search" value="${escapeHTML(searchTerm)}" placeholder="Search by bill number, patient name, Patient ID, or doctor..." />
            <select id="hist-pay-filter" aria-label="Filter by payment method">
              <option value="ALL" ${payFilter === "ALL" ? "selected" : ""}>All Payment Methods</option>
              <option value="Cash" ${payFilter === "Cash" ? "selected" : ""}>Cash</option>
              <option value="Card" ${payFilter === "Card" ? "selected" : ""}>Card</option>
              <option value="UPI" ${payFilter === "UPI" ? "selected" : ""}>UPI</option>
            </select>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Bill Number</th>
                  <th>Patient Name</th>
                  <th>Patient ID</th>
                  <th>Bill Date</th>
                  <th>Medicines</th>
                  <th>Total Amount</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${
                  filtered.length === 0
                    ? `<tr><td colspan="9" style="text-align:center;color:var(--text-light);">No matching bills found.</td></tr>`
                    : filtered
                        .map(
                          (b) => `
                    <tr>
                      <td><strong>${escapeHTML(b.billNumber)}</strong></td>
                      <td>${escapeHTML(b.patientName)}</td>
                      <td>${escapeHTML(b.patientId)}</td>
                      <td>${escapeHTML(formatDateTime(b.createdAt))}</td>
                      <td>${(b.items || []).length}</td>
                      <td><strong>${formatCurrency(b.grandTotal)}</strong></td>
                      <td><span class="badge badge-blue">${escapeHTML(b.paymentMethod)}</span></td>
                      <td><span class="badge badge-green">${escapeHTML(b.status)}</span></td>
                      <td>
                        <button type="button" class="btn btn-outline btn-sm hist-reprint" data-id="${escapeHTML(b.id)}">
                          View / Reprint
                        </button>
                      </td>
                    </tr>
                  `
                        )
                        .join("")
                }
              </tbody>
            </table>
          </div>
        </div>
      `;

      const searchEl = container.querySelector("#hist-search");
      searchEl.addEventListener("input", () => {
        searchTerm = searchEl.value;
        draw();
        const next = container.querySelector("#hist-search");
        if (next) {
          next.focus();
          next.setSelectionRange(searchTerm.length, searchTerm.length);
        }
      });

      const payEl = container.querySelector("#hist-pay-filter");
      payEl.addEventListener("change", () => {
        payFilter = payEl.value;
        draw();
      });

      container.querySelectorAll(".hist-reprint").forEach((btn) => {
        btn.addEventListener("click", () => {
          const bill = bills.find((b) => b.id === btn.dataset.id);
          if (bill) receipt.openReceiptModal(bill);
        });
      });
    }

    draw();
  }

  global.MediSphere = global.MediSphere || {};
  global.MediSphere.views = global.MediSphere.views || {};
  global.MediSphere.views.history = { render };
})(typeof window !== "undefined" ? window : globalThis);
