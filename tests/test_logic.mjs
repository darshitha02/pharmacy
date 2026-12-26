import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// Minimal browser localStorage + window shim for testing Vanilla JS modules in Node
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};
globalThis.window = globalThis;

const calc = require("../js/calc.js");
require("../js/storage.js");
require("../js/seed.js");

const { storage, seed } = globalThis.MediSphere;

// 1. Seed verification
seed.ensureSeeded();
const meds = storage.getMedicines();
const rxs = storage.getPrescriptions();
const bills = storage.getBills();

assert.ok(meds.length >= 30, `Expected >= 30 medicines, got ${meds.length}`);
assert.ok(rxs.length >= 5, `Expected >= 5 prescriptions, got ${rxs.length}`);
assert.ok(rxs.some((r) => r.checkWithDoctor), "Expected at least one Check with doctor prescription");
assert.ok(bills.length >= 3, "Expected sample billing history");

let expiredCount = 0;
let exp30 = 0;
let exp60 = 0;
let exp90 = 0;
let lowStock = 0;
let multiBatch = 0;

for (const m of meds) {
  if ((m.batches || []).length > 1) multiBatch++;
  if (calc.getTotalValidStock(m) < m.reorderLevel) lowStock++;
  for (const b of m.batches || []) {
    const st = calc.getExpiryStatus(b.expiryDate);
    if (st.bucket === "expired") expiredCount++;
    if (st.bucket === "30") exp30++;
    if (st.bucket === "60") exp60++;
    if (st.bucket === "90") exp90++;
  }
}

assert.ok(multiBatch >= 5, "Expected multiple batches for selected medicines");
assert.ok(expiredCount >= 3, "Expected expired batches");
assert.ok(exp30 >= 2 && exp60 >= 2 && exp90 >= 2, "Expected batches in 30/60/90 day windows");
assert.ok(lowStock >= 4, "Expected low-stock medicines");

// 2. GST-inclusive extraction math verification
const line = calc.calculateLineItem({ qty: 2, mrp: 112, discountPct: 10, gstPct: 12 });
// subtotal = 224, disc = 22.40, net = 201.60, taxable = 201.60 / 1.12 = 180.00, gst = 21.60
assert.equal(line.subtotal, 224);
assert.equal(line.discountAmount, 22.4);
assert.equal(line.lineTotal, 201.6);
assert.equal(line.taxableValue, 180);
assert.equal(line.gstAmount, 21.6);

// 3. FEFO batch selection excludes expired batches and picks earliest valid expiry
const med01 = meds.find((m) => m.id === "med_01");
const fefo = calc.getValidBatchesFEFO(med01);
assert.equal(fefo[0].batchId, "b_01_2", "FEFO must skip expired b_01_1 and pick earliest valid b_01_2");
assert.ok(fefo.every((b) => calc.daysUntilExpiry(b.expiryDate) >= 0));

// 4. Reject expired batch billing
assert.throws(
  () =>
    storage.commitBillTransaction({
      transactionId: "tx_expired_test",
      patient: { patientName: "Test", patientId: "P-1", age: 30, gender: "Male", doctorName: "Dr. X", prescriptionDate: "2026-12-25" },
      items: [
        {
          medicineId: "med_01",
          brandName: med01.brandName,
          genericName: med01.genericName,
          strength: med01.strength,
          form: med01.form,
          batchId: "b_01_1",
          batchNumber: "PR-2401",
          expiryDate: med01.batches[0].expiryDate,
          qty: 1,
          mrp: med01.mrp,
          discountPct: 0,
          gstPct: med01.gstPct,
        },
      ],
      totals: calc.calculateBillTotals([{ qty: 1, mrp: med01.mrp, discountPct: 0, gstPct: med01.gstPct }]),
      paymentMethod: "Cash",
      staffName: "Pharmacy Counter Staff",
    }),
  /Expired batch/
);

// 5. Reject billing beyond available stock
assert.throws(
  () =>
    storage.commitBillTransaction({
      transactionId: "tx_overstock_test",
      patient: { patientName: "Test", patientId: "P-1", age: 30, gender: "Male", doctorName: "Dr. X", prescriptionDate: "2026-12-25" },
      items: [
        {
          medicineId: "med_01",
          brandName: med01.brandName,
          genericName: med01.genericName,
          strength: med01.strength,
          form: med01.form,
          batchId: "b_01_2",
          batchNumber: "PR-2508",
          expiryDate: fefo[0].expiryDate,
          qty: 9999,
          mrp: med01.mrp,
          discountPct: 0,
          gstPct: med01.gstPct,
        },
      ],
      totals: calc.calculateBillTotals([{ qty: 9999, mrp: med01.mrp, discountPct: 0, gstPct: med01.gstPct }]),
      paymentMethod: "Cash",
      staffName: "Pharmacy Counter Staff",
    }),
  /Insufficient stock/
);

// 6. Idempotent bill commit deducts stock exactly once
const beforeQty = fefo[0].qty;
const validItem = {
  medicineId: "med_01",
  brandName: med01.brandName,
  genericName: med01.genericName,
  strength: med01.strength,
  form: med01.form,
  batchId: "b_01_2",
  batchNumber: "PR-2508",
  expiryDate: fefo[0].expiryDate,
  qty: 5,
  mrp: med01.mrp,
  discountPct: 0,
  gstPct: med01.gstPct,
  ...calc.calculateLineItem({ qty: 5, mrp: med01.mrp, discountPct: 0, gstPct: med01.gstPct }),
};
const totals = calc.calculateBillTotals([validItem]);

const res1 = storage.commitBillTransaction({
  transactionId: "tx_idem_1",
  patient: { patientName: "Test Patient", patientId: "P-99", age: 40, gender: "Female", doctorName: "Dr. Rao", prescriptionDate: "2026-12-25" },
  items: [validItem],
  totals,
  paymentMethod: "UPI",
  staffName: "Pharmacy Counter Staff",
});
assert.equal(res1.duplicate, false);

// Second call with same transactionId must NOT deduct again
const res2 = storage.commitBillTransaction({
  transactionId: "tx_idem_1",
  patient: { patientName: "Test Patient", patientId: "P-99", age: 40, gender: "Female", doctorName: "Dr. Rao", prescriptionDate: "2026-12-25" },
  items: [validItem],
  totals,
  paymentMethod: "UPI",
  staffName: "Pharmacy Counter Staff",
});
assert.equal(res2.duplicate, true);
assert.equal(res2.bill.billNumber, res1.bill.billNumber);

const afterMed = storage.getMedicines().find((m) => m.id === "med_01");
const afterBatch = afterMed.batches.find((b) => b.batchId === "b_01_2");
assert.equal(afterBatch.qty, beforeQty - 5, "Stock must be deducted exactly once");

console.log(
  `ALL TESTS PASSED: ${meds.length} medicines (${multiBatch} multi-batch, ${expiredCount} expired, ${exp30}/${exp60}/${exp90} expiring 30/60/90d, ${lowStock} low-stock), ${rxs.length} prescriptions, GST & FEFO & idempotency verified.`
);
