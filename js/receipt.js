(function (global) {
  "use strict";

  const HOSPITAL_NAME = "Swetha Medicals";
  const HOSPITAL_ADDRESS =
    "42 Health Park Avenue, Sector 18, Bengaluru - 560001 | Ph: +91 80 4123 3600 | DL No: KA-BLR-SM-9042";

  function openReceiptModal(bill) {
    const { escapeHTML, formatCurrency, formatDateTime } = global.MediSphere.storage;
    let layoutMode = "a4";

    const existing = document.getElementById("receipt-modal-root");
    if (existing) existing.remove();

    const modal = document.createElement("div");
    modal.id = "receipt-modal-root";
    modal.className = "modal-backdrop";

    function renderReceiptBody() {
      const sheetClass = layoutMode === "thermal" ? "receipt-sheet thermal" : "receipt-sheet";
      const rowsHtml = (bill.items || [])
        .map(
          (item, i) => `
          <tr>
            <td>${i + 1}</td>
            <td>
              <strong>${escapeHTML(item.brandName)}</strong><br/>
              <small>${escapeHTML(item.genericName)} (${escapeHTML(item.strength)}) · Batch ${escapeHTML(item.batchNumber)}</small>
            </td>
            <td>${item.qty}</td>
            <td>${formatCurrency(item.mrp)}</td>
            <td>${item.discountPct}% (${formatCurrency(item.discountAmount)})</td>
            <td>${item.gstPct}% (${formatCurrency(item.gstAmount)})</td>
            <td><strong>${formatCurrency(item.lineTotal)}</strong></td>
          </tr>
        `
        )
        .join("");

      return `
        <div id="printable-receipt-area" class="${sheetClass}">
          <div class="receipt-header">
            <h2>${HOSPITAL_NAME}</h2>
            <div style="font-size:0.78rem;color:#475569;margin-top:3px;">${HOSPITAL_ADDRESS}</div>
            <div style="font-weight:700;margin-top:6px;letter-spacing:0.05em;">PHARMACY TAX INVOICE / RECEIPT</div>
          </div>

          <div class="receipt-meta">
            <div><strong>Bill No:</strong> ${escapeHTML(bill.billNumber)}</div>
            <div><strong>Date &amp; Time:</strong> ${escapeHTML(formatDateTime(bill.createdAt))}</div>
            <div><strong>Patient Name:</strong> ${escapeHTML(bill.patientName)}</div>
            <div><strong>Patient ID:</strong> ${escapeHTML(bill.patientId)}</div>
            <div><strong>Doctor:</strong> ${escapeHTML(bill.doctorName)}</div>
            <div><strong>Payment Method:</strong> ${escapeHTML(bill.paymentMethod)}</div>
            <div><strong>Staff:</strong> ${escapeHTML(bill.staffName)}</div>
            <div><strong>Status:</strong> ${escapeHTML(bill.status)}</div>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Medicine &amp; Strength</th>
                  <th>Qty</th>
                  <th>MRP</th>
                  <th>Discount</th>
                  <th>GST (Incl.)</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>

          <div style="max-width:300px;margin-left:auto;margin-top:12px;">
            <div class="summary-row"><span>Subtotal (MRP)</span><span>${formatCurrency(bill.subtotal)}</span></div>
            <div class="summary-row"><span>Total Discount</span><span>- ${formatCurrency(bill.totalDiscount)}</span></div>
            <div class="summary-row"><span>Taxable Value</span><span>${formatCurrency(bill.totalTaxable)}</span></div>
            <div class="summary-row"><span>Included GST</span><span>${formatCurrency(bill.totalGst)}</span></div>
            <div class="summary-row grand"><span>Grand Total</span><span>${formatCurrency(bill.grandTotal)}</span></div>
          </div>

          <div class="receipt-footer">
            MRP is inclusive of GST. Please verify medicines and expiry dates at the counter before leaving.<br/>
            Thank you for choosing ${HOSPITAL_NAME}.
          </div>
        </div>
      `;
    }

    function mount() {
      modal.innerHTML = `
        <div class="modal-card" role="dialog" aria-modal="true" aria-label="Pharmacy Receipt">
          <div class="modal-header no-print">
            <h3>Pharmacy Receipt — ${escapeHTML(bill.billNumber)}</h3>
            <div style="display:flex;gap:8px;align-items:center;">
              <button type="button" class="btn btn-outline btn-sm" id="toggle-receipt-layout">
                Switch to ${layoutMode === "a4" ? "80mm Thermal" : "A4 Invoice"}
              </button>
              <button type="button" class="btn btn-primary btn-sm" id="print-receipt-now">Print Bill</button>
              <button type="button" class="btn btn-outline btn-sm" id="close-receipt-modal">Close</button>
            </div>
          </div>
          ${renderReceiptBody()}
        </div>
      `;

      modal.querySelector("#toggle-receipt-layout").addEventListener("click", () => {
        layoutMode = layoutMode === "a4" ? "thermal" : "a4";
        mount();
      });

      modal.querySelector("#print-receipt-now").addEventListener("click", () => {
        window.print();
      });

      modal.querySelector("#close-receipt-modal").addEventListener("click", () => {
        modal.remove();
      });
    }

    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.remove();
    });

    mount();
    document.body.appendChild(modal);
  }

  global.MediSphere = global.MediSphere || {};
  global.MediSphere.receipt = {
    openReceiptModal,
  };
})(typeof window !== "undefined" ? window : globalThis);
