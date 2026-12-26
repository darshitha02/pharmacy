(function (global) {
  "use strict";

  const MS_PER_DAY = 24 * 60 * 60 * 1000;

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function parseISODateLocal(dateStr) {
    if (!dateStr) return null;
    const parts = String(dateStr).split("-");
    if (parts.length !== 3) return null;
    const y = Number(parts[0]);
    const m = Number(parts[1]) - 1;
    const d = Number(parts[2]);
    return new Date(y, m, d, 0, 0, 0, 0);
  }

  function getTodayLocal() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  }

  function daysUntilExpiry(expiryDateStr, refDate) {
    const exp = parseISODateLocal(expiryDateStr);
    if (!exp) return 9999;
    const base = refDate || getTodayLocal();
    return Math.floor((exp.getTime() - base.getTime()) / MS_PER_DAY);
  }

  /**
   * Returns expiry status bucket:
   * - "expired": days < 0 (strictly past expiry date; never sellable)
   * - "30": 0 <= days <= 30 (orange)
   * - "60": 31 <= days <= 60 (warning)
   * - "90": 61 <= days <= 90 (alert)
   * - "ok": days > 90
   */
  function getExpiryStatus(expiryDateStr, refDate) {
    const days = daysUntilExpiry(expiryDateStr, refDate);
    if (days < 0) return { bucket: "expired", days, label: "Expired" };
    if (days <= 30) return { bucket: "30", days, label: "Expiring <= 30d" };
    if (days <= 60) return { bucket: "60", days, label: "Expiry Warning (<= 60d)" };
    if (days <= 90) return { bucket: "90", days, label: "Expiry Alert (<= 90d)" };
    return { bucket: "ok", days, label: "Valid" };
  }

  /**
   * Returns valid (non-expired, qty > 0) batches sorted by earliest expiry date first (FEFO).
   */
  function getValidBatchesFEFO(medicine, refDate) {
    if (!medicine || !Array.isArray(medicine.batches)) return [];
    return medicine.batches
      .filter((b) => Number(b.qty) > 0 && daysUntilExpiry(b.expiryDate, refDate) >= 0)
      .slice()
      .sort((a, b) => String(a.expiryDate).localeCompare(String(b.expiryDate)));
  }

  function getTotalValidStock(medicine, refDate) {
    return getValidBatchesFEFO(medicine, refDate).reduce((sum, b) => sum + Number(b.qty), 0);
  }

  /**
   * GST Rule: MRP is GST-inclusive.
   * Extract GST component from the discounted GST-inclusive amount rather than adding GST again.
   *   subtotal = qty * mrp
   *   discountAmount = subtotal * (discountPct / 100)
   *   netAmount = subtotal - discountAmount (GST-inclusive payable)
   *   taxableValue = netAmount / (1 + gstPct / 100)
   *   gstAmount = netAmount - taxableValue
   */
  function calculateLineItem({ qty, mrp, discountPct, gstPct }) {
    const q = Math.max(0, Number(qty) || 0);
    const price = Math.max(0, Number(mrp) || 0);
    const disc = Math.min(100, Math.max(0, Number(discountPct) || 0));
    const gst = Math.max(0, Number(gstPct) || 0);

    const subtotal = round2(q * price);
    const discountAmount = round2((subtotal * disc) / 100);
    const netAmount = round2(subtotal - discountAmount);
    const taxableValue = gst > 0 ? round2(netAmount / (1 + gst / 100)) : netAmount;
    const gstAmount = round2(netAmount - taxableValue);

    return {
      qty: q,
      mrp: price,
      discountPct: disc,
      gstPct: gst,
      subtotal,
      discountAmount,
      taxableValue,
      gstAmount,
      lineTotal: netAmount,
    };
  }

  function calculateBillTotals(items) {
    let subtotal = 0;
    let totalDiscount = 0;
    let totalTaxable = 0;
    let totalGst = 0;
    let grandTotal = 0;

    for (const item of items || []) {
      const line = calculateLineItem(item);
      subtotal = round2(subtotal + line.subtotal);
      totalDiscount = round2(totalDiscount + line.discountAmount);
      totalTaxable = round2(totalTaxable + line.taxableValue);
      totalGst = round2(totalGst + line.gstAmount);
      grandTotal = round2(grandTotal + line.lineTotal);
    }

    return {
      subtotal,
      totalDiscount,
      totalTaxable,
      totalGst,
      grandTotal,
    };
  }

  const api = {
    round2,
    parseISODateLocal,
    getTodayLocal,
    daysUntilExpiry,
    getExpiryStatus,
    getValidBatchesFEFO,
    getTotalValidStock,
    calculateLineItem,
    calculateBillTotals,
  };

  global.MediSphere = global.MediSphere || {};
  global.MediSphere.calc = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
