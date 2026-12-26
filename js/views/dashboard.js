(function (global) {
  "use strict";

  function render(container) {
    const { storage, calc, app, receipt } = global.MediSphere;
    const { escapeHTML, formatCurrency, formatDateISO, formatDateTime } = storage;

    const medicines = storage.getMedicines();
    const bills = storage.getBills();
    const todayISO = formatDateISO(new Date());

    let totalAvailableStock = 0;
    let lowStockCount = 0;
    let expiredBatchesCount = 0;
    let expiring90Count = 0;

    const lowStockAlerts = [];
    const expiryAlerts = [];

    for (const med of medicines) {
      const validStock = calc.getTotalValidStock(med);
      totalAvailableStock += validStock;

      if (validStock < Number(med.reorderLevel || 0)) {
        lowStockCount++;
        lowStockAlerts.push({ med, validStock });
      }

      for (const b of med.batches || []) {
        if (Number(b.qty) <= 0) continue;
        const st = calc.getExpiryStatus(b.expiryDate);
        if (st.bucket === "expired") {
          expiredBatchesCount++;
          expiryAlerts.push({ med, batch: b, status: st });
        } else if (st.bucket === "30" || st.bucket === "60" || st.bucket === "90") {
          expiring90Count++;
          expiryAlerts.push({ med, batch: b, status: st });
        }
      }
    }

    const todaysBills = bills.filter((b) => b.billDate === todayISO);
    const todaysSales = todaysBills.reduce((sum, b) => sum + Number(b.grandTotal || 0), 0);

    expiryAlerts.sort((a, b) => a.status.days - b.status.days);
    lowStockAlerts.sort((a, b) => a.validStock - b.validStock);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h2>Pharmacy Dashboard</h2>
          <p>Real-time counter summary, alerts, and daily billing overview.</p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline" id="dash-go-rx">Paper Prescriptions</button>
          <button type="button" class="btn btn-primary" id="dash-new-billing">+ New Billing</button>
        </div>
      </div>

      <section class="stats-grid" aria-label="Pharmacy summary metrics">
        <div class="stat-card">
          <div class="stat-label">Total Medicines</div>
          <div class="stat-value">${medicines.length}</div>
          <div class="stat-sub">Catalog SKUs</div>
        </div>
        <div class="stat-card teal">
          <div class="stat-label">Total Available Stock</div>
          <div class="stat-value">${totalAvailableStock}</div>
          <div class="stat-sub">Non-expired units</div>
        </div>
        <div class="stat-card orange">
          <div class="stat-label">Low-Stock Medicines</div>
          <div class="stat-value">${lowStockCount}</div>
          <div class="stat-sub">Below reorder level</div>
        </div>
        <div class="stat-card danger">
          <div class="stat-label">Expired Batches</div>
          <div class="stat-value">${expiredBatchesCount}</div>
          <div class="stat-sub">Blocked from billing</div>
        </div>
        <div class="stat-card warning">
          <div class="stat-label">Expiring Within 90 Days</div>
          <div class="stat-value">${expiring90Count}</div>
          <div class="stat-sub">Active batches at risk</div>
        </div>
        <div class="stat-card success">
          <div class="stat-label">Today's Total Sales</div>
          <div class="stat-value">${formatCurrency(todaysSales)}</div>
          <div class="stat-sub">GST-inclusive revenue</div>
        </div>
        <div class="stat-card teal">
          <div class="stat-label">Today's Total Bills</div>
          <div class="stat-value">${todaysBills.length}</div>
          <div class="stat-sub">Completed invoices</div>
        </div>
      </section>

      <div class="card" style="margin-bottom:18px;">
        <div class="card-title">
          <span>Recent Billing Transactions</span>
          <button type="button" class="btn btn-outline btn-sm" id="dash-all-bills">View All History</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Bill No.</th>
                <th>Patient</th>
                <th>Date &amp; Time</th>
                <th>Items</th>
                <th>Payment</th>
                <th>Total</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${
                bills.slice(0, 6).length === 0
                  ? `<tr><td colspan="7" style="text-align:center;color:var(--text-light);">No billing transactions recorded yet.</td></tr>`
                  : bills
                      .slice(0, 6)
                      .map(
                        (b) => `
                  <tr>
                    <td><strong>${escapeHTML(b.billNumber)}</strong></td>
                    <td>${escapeHTML(b.patientName)} <small style="color:var(--text-light);">(${escapeHTML(b.patientId)})</small></td>
                    <td>${escapeHTML(formatDateTime(b.createdAt))}</td>
                    <td>${(b.items || []).length}</td>
                    <td><span class="badge badge-blue">${escapeHTML(b.paymentMethod)}</span></td>
                    <td><strong>${formatCurrency(b.grandTotal)}</strong></td>
                    <td>
                      <button type="button" class="btn btn-outline btn-sm dash-view-bill" data-bill-id="${escapeHTML(b.id)}">
                        View / Print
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

      <div class="two-col-grid">
        <div class="card">
          <div class="card-title">
            <span>Low-Stock Alerts (${lowStockAlerts.length})</span>
            <button type="button" class="btn btn-outline btn-sm" id="dash-go-lowstock">Manage Low Stock</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Valid Stock</th>
                  <th>Reorder Level</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${
                  lowStockAlerts.slice(0, 6).length === 0
                    ? `<tr><td colspan="4" style="color:var(--text-light);">All medicines are sufficiently stocked.</td></tr>`
                    : lowStockAlerts
                        .slice(0, 6)
                        .map(
                          ({ med, validStock }) => `
                    <tr>
                      <td><strong>${escapeHTML(med.brandName)}</strong><br/><small>${escapeHTML(med.strength)}</small></td>
                      <td><strong>${validStock}</strong></td>
                      <td>${med.reorderLevel}</td>
                      <td><span class="badge ${validStock === 0 ? "badge-red" : "badge-orange"}">${validStock === 0 ? "Out of Stock" : "Low Stock"}</span></td>
                    </tr>
                  `
                        )
                        .join("")
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-title">
            <span>Expiry Alerts (${expiryAlerts.length})</span>
            <button type="button" class="btn btn-outline btn-sm" id="dash-go-expiry">Manage Expiry</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Medicine &amp; Batch</th>
                  <th>Expiry Date</th>
                  <th>Qty</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${
                  expiryAlerts.slice(0, 6).length === 0
                    ? `<tr><td colspan="4" style="color:var(--text-light);">No expired or near-expiry batches.</td></tr>`
                    : expiryAlerts
                        .slice(0, 6)
                        .map(({ med, batch, status }) => {
                          const badgeClass =
                            status.bucket === "expired"
                              ? "badge-red"
                              : status.bucket === "30"
                              ? "badge-orange"
                              : "badge-yellow";
                          return `
                      <tr>
                        <td><strong>${escapeHTML(med.brandName)}</strong><br/><small>Batch ${escapeHTML(batch.batchNumber)}</small></td>
                        <td>${escapeHTML(batch.expiryDate)}</td>
                        <td>${batch.qty}</td>
                        <td><span class="badge ${badgeClass}">${escapeHTML(status.label)}</span></td>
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
    `;

    container.querySelector("#dash-new-billing").addEventListener("click", () => app.navigate("billing"));
    container.querySelector("#dash-go-rx").addEventListener("click", () => app.navigate("prescriptions"));
    container.querySelector("#dash-all-bills").addEventListener("click", () => app.navigate("history"));
    container.querySelector("#dash-go-lowstock").addEventListener("click", () => app.navigate("lowstock"));
    container.querySelector("#dash-go-expiry").addEventListener("click", () => app.navigate("expiry"));

    container.querySelectorAll(".dash-view-bill").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bill = bills.find((b) => b.id === btn.dataset.billId);
        if (bill) receipt.openReceiptModal(bill);
      });
    });
  }

  global.MediSphere = global.MediSphere || {};
  global.MediSphere.views = global.MediSphere.views || {};
  global.MediSphere.views.dashboard = { render };
})(typeof window !== "undefined" ? window : globalThis);
