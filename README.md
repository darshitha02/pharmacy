# Swetha Medicals — Pharmacy Management Module

A browser-based hospital pharmacy counter, billing, inventory, expiry, and paper-prescription management demo built strictly with **HTML**, **CSS**, **Vanilla JavaScript**, and **`localStorage`**.

## How to Run

No backend or build step is required.
- Double-click **`login.html`** (or `index.html`, which redirects unauthenticated users to `login.html`) in your browser.
- Or serve locally with any static server:
  ```powershell
  cd C:\Users\darsh\.gemini\antigravity\scratch\medisphere-360
  python -m http.server 8080
  ```
  Then open `http://localhost:8080/login.html`.

### Demo Credentials
- **Username**: `pharmacy`
- **Password**: `pharmacy123`

## Implemented Modules
- **Pharmacy Login (`login.html`)**: Staff authentication and route protection for all pharmacy screens.
- **Dashboard**: 7 live summary cards (total medicines, available stock, low-stock count, expired batches, expiring within 90 days, today's sales, today's bills), recent transactions, low-stock alerts, and expiry alerts.
- **New Billing Counter**: Patient & paper prescription info, brand/generic autocomplete (`>= 2` chars with keyboard navigation), automatic earliest-valid-batch selection (FEFO), strict blocking of expired stock and over-stock quantities, GST-inclusive tax extraction, Cash/Card/UPI payment confirmation, idempotent stock deduction, and printable A4/80mm thermal receipt.
- **Billing History**: Searchable completed invoices with View & Reprint.
- **Stock Details & Add Medicine**: Multi-batch inventory management, search, form filter, add/edit medicines, add batches, and update batch quantities.
- **Expiry Management**: Red (expired), Orange (`<= 30 days`), Warning (`<= 60 days`), and Alert (`<= 90 days`) views with filters.
- **Low Stock Management**: Medicines below reorder level with one-click Add Stock restocking.
- **Prescriptions**: Pharmacy-side log of paper prescriptions with client-side canvas image compression, manual entry only, `Check with doctor` billing block, and Pending / Partly Dispensed / Dispensed tracking.

## Verification
Run the automated core logic tests with Node.js:
```powershell
node tests/test_logic.mjs
```
