(function (global) {
  "use strict";

  function render(container) {
    const { storage, calc } = global.MediSphere;
    const { escapeHTML } = storage;

    let filterBucket = "ALL"; // ALL | expired | 30 | 60 | 90
    let searchTerm = "";

    function draw() {
      const medicines = storage.getMedicines();
      const rows = [];

      for (const med of medicines) {
        for (const batch of med.batches || []) {
          if (Number(batch.qty) <= 0) continue;
          const status = calc.getExpiryStatus(batch.expiryDate);
          if (status.bucket === "ok" && filterBucket !== "ALL") continue;
          if (filterBucket === "expired" && status.bucket !== "expired") continue;
          if (filterBucket === "30" && status.bucket !== "30") continue;
          if (filterBucket === "60" && !(status.bucket === "30" || status.bucket === "60")) continue;
          if (filterBucket === "90" && !(status.bucket === "30" || status.bucket === "60" || status.bucket === "90")) continue;

          const q = searchTerm.trim().toLowerCase();
          if (
            q &&
            !med.brandName.toLowerCase().includes(q) &&
            !med.genericName.toLowerCase().includes(q) &&
            !batch.batchNumber.toLowerCase().includes(q)
          ) {
            continue;
          }
          rows.push({ med, batch, status });
        }
      }

      rows.sort((a, b) => a.status.days - b.status.days);

      container.innerHTML = `
        <div class="page-header">
          <div>
            <h2>Expiry Management</h2>
            <p>Track expired and near-expiry batches. Expired batches are strictly blocked from billing.</p>
          </div>
        </div>

        <div class="card">
          <div class="toolbar">
            <input type="search" id="exp-search" value="${escapeHTML(searchTerm)}" placeholder="Search medicine or batch number..." />
            <select id="exp-filter" aria-label="Filter by expiry window">
              <option value="ALL" ${filterBucket === "ALL" ? "selected" : ""}>All Batches</option>
              <option value="expired" ${filterBucket === "expired" ? "selected" : ""}>Expired Only (Red)</option>
              <option value="30" ${filterBucket === "30" ? "selected" : ""}>Expiring within 30 Days (Orange)</option>
              <option value="60" ${filterBucket === "60" ? "selected" : ""}>Expiring within 60 Days (Warning)</option>
              <option value="90" ${filterBucket === "90" ? "selected" : ""}>Expiring within 90 Days (Alert)</option>
            </select>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Brand &amp; Generic</th>
                  <th>Strength / Form</th>
                  <th>Batch No.</th>
                  <th>Expiry Date</th>
                  <th>Days Left</th>
                  <th>Qty</th>
                  <th>Expiry Status</th>
                  <th>Billing Eligibility</th>
                </tr>
              </thead>
              <tbody>
                ${
                  rows.length === 0
                    ? `<tr><td colspan="8" style="text-align:center;color:var(--text-light);">No batches match this expiry filter.</td></tr>`
                    : rows
                        .map(({ med, batch, status }) => {
                          const rowClass =
                            status.bucket === "expired"
                              ? "row-expired"
                              : status.bucket === "30"
                              ? "row-exp30"
                              : status.bucket === "60"
                              ? "row-exp60"
                              : "";
                          const badgeClass =
                            status.bucket === "expired"
                              ? "badge-red"
                              : status.bucket === "30"
                              ? "badge-orange"
                              : status.bucket === "60" || status.bucket === "90"
                              ? "badge-yellow"
                              : "badge-green";
                          return `
                      <tr class="${rowClass}">
                        <td><strong>${escapeHTML(med.brandName)}</strong><br/><small>${escapeHTML(med.genericName)}</small></td>
                        <td>${escapeHTML(med.strength)} (${escapeHTML(med.form)})</td>
                        <td><strong>${escapeHTML(batch.batchNumber)}</strong></td>
                        <td>${escapeHTML(batch.expiryDate)}</td>
                        <td>${status.days < 0 ? `${Math.abs(status.days)}d ago` : `${status.days}d`}</td>
                        <td>${batch.qty}</td>
                        <td><span class="badge ${badgeClass}">${escapeHTML(status.label)}</span></td>
                        <td>
                          ${
                            status.bucket === "expired"
                              ? `<span class="badge badge-red">Blocked (Expired)</span>`
                              : `<span class="badge badge-teal">Sellable</span>`
                          }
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

      const searchEl = container.querySelector("#exp-search");
      searchEl.addEventListener("input", () => {
        searchTerm = searchEl.value;
        draw();
        const next = container.querySelector("#exp-search");
        if (next) {
          next.focus();
          next.setSelectionRange(searchTerm.length, searchTerm.length);
        }
      });

      const filterEl = container.querySelector("#exp-filter");
      filterEl.addEventListener("change", () => {
        filterBucket = filterEl.value;
        draw();
      });
    }

    draw();
  }

  global.MediSphere = global.MediSphere || {};
  global.MediSphere.views = global.MediSphere.views || {};
  global.MediSphere.views.expiry = { render };
})(typeof window !== "undefined" ? window : globalThis);
