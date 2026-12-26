(function (global) {
  "use strict";

  const KEYS = {
    SESSION: "medisphere360_session",
    MEDICINES: "medisphere360_medicines",
    BILLS: "medisphere360_bills",
    PRESCRIPTIONS: "medisphere360_prescriptions",
    TX_LOG: "medisphere360_tx_log",
    SEEDED: "medisphere360_seeded_v1",
  };

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function getSession() {
    return readJSON(KEYS.SESSION, null);
  }

  function setSession(session) {
    writeJSON(KEYS.SESSION, session);
  }

  function clearSession() {
    localStorage.removeItem(KEYS.SESSION);
  }

  function requireAuth() {
    const sess = getSession();
    if (!sess || !sess.username) {
      window.location.href = "login.html";
      return null;
    }
    return sess;
  }

  function getMedicines() {
    return readJSON(KEYS.MEDICINES, []);
  }

  function saveMedicines(list) {
    writeJSON(KEYS.MEDICINES, list);
  }

  function getBills() {
    return readJSON(KEYS.BILLS, []);
  }

  function saveBills(list) {
    writeJSON(KEYS.BILLS, list);
  }

  function getPrescriptions() {
    return readJSON(KEYS.PRESCRIPTIONS, []);
  }

  function savePrescriptions(list) {
    writeJSON(KEYS.PRESCRIPTIONS, list);
  }

  function getTxLog() {
    return readJSON(KEYS.TX_LOG, {});
  }

  function saveTxLog(log) {
    writeJSON(KEYS.TX_LOG, log);
  }

  function uid(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function formatDateISO(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function formatDateTime(isoStr) {
    try {
      return new Date(isoStr).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoStr;
    }
  }

  function formatCurrency(val) {
    return `₹${Number(val || 0).toFixed(2)}`;
  }

  function escapeHTML(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /**
   * Commits a confirmed bill atomically & idempotently:
   * - Prevents double stock deduction for the same transactionId.
   * - Rejects expired batches or insufficient stock.
   * - Deducts sold quantities from exact medicine + batch.
   * - Saves completed bill and updates linked prescription status if provided.
   */
  function commitBillTransaction({
    transactionId,
    patient,
    items,
    totals,
    paymentMethod,
    staffName,
    linkedPrescriptionId,
  }) {
    const txLog = getTxLog();
    if (txLog[transactionId]) {
      return { duplicate: true, bill: txLog[transactionId] };
    }

    const calc = global.MediSphere.calc;
    const medicines = getMedicines();

    // Validate every line before mutating any stock
    for (const line of items) {
      const med = medicines.find((m) => m.id === line.medicineId);
      if (!med) {
        throw new Error(`Medicine not found: ${line.brandName}`);
      }
      const batch = (med.batches || []).find((b) => b.batchId === line.batchId);
      if (!batch) {
        throw new Error(`Batch ${line.batchNumber} not found for ${med.brandName} ${med.strength}`);
      }
      if (calc.daysUntilExpiry(batch.expiryDate) < 0) {
        throw new Error(`Expired batch ${batch.batchNumber} cannot be sold (${med.brandName}).`);
      }
      if (Number(line.qty) <= 0) {
        throw new Error(`Invalid quantity for ${med.brandName}.`);
      }
      if (Number(line.qty) > Number(batch.qty)) {
        throw new Error(
          `Insufficient stock in batch ${batch.batchNumber} for ${med.brandName} ${med.strength} (Available: ${batch.qty}).`
        );
      }
    }

    // Deduct stock after validation passes
    for (const line of items) {
      const med = medicines.find((m) => m.id === line.medicineId);
      const batch = med.batches.find((b) => b.batchId === line.batchId);
      batch.qty = Math.max(0, Number(batch.qty) - Number(line.qty));
    }
    saveMedicines(medicines);

    const bills = getBills();
    const now = new Date();
    const dateTag = formatDateISO(now).replace(/-/g, "");
    const billNumber = `SM-${dateTag}-${String(bills.length + 1).padStart(4, "0")}`;

    const billRecord = {
      id: uid("bill"),
      transactionId,
      billNumber,
      createdAt: now.toISOString(),
      billDate: formatDateISO(now),
      patientName: patient.patientName,
      patientId: patient.patientId,
      age: patient.age,
      gender: patient.gender,
      doctorName: patient.doctorName,
      prescriptionDate: patient.prescriptionDate,
      linkedPrescriptionId: linkedPrescriptionId || null,
      items: items.map((i) => ({ ...i })),
      subtotal: totals.subtotal,
      totalDiscount: totals.totalDiscount,
      totalTaxable: totals.totalTaxable,
      totalGst: totals.totalGst,
      grandTotal: totals.grandTotal,
      paymentMethod,
      staffName,
      status: "Paid",
    };

    bills.unshift(billRecord);
    saveBills(bills);

    // Update linked prescription status if applicable
    if (linkedPrescriptionId) {
      const rxs = getPrescriptions();
      const rx = rxs.find((r) => r.id === linkedPrescriptionId);
      if (rx) {
        const billedNames = new Set(items.map((i) => i.genericName.toLowerCase()));
        const totalPrescribed = (rx.items || []).length;
        const matchedCount = (rx.items || []).filter((ri) =>
          billedNames.has(String(ri.medicineName || "").toLowerCase()) ||
          items.some((bi) =>
            `${bi.brandName} ${bi.genericName}`
              .toLowerCase()
              .includes(String(ri.medicineName || "").toLowerCase())
          )
        ).length;
        rx.status = matchedCount >= totalPrescribed && totalPrescribed > 0 ? "Dispensed" : "Partly Dispensed";
        savePrescriptions(rxs);
      }
    }

    txLog[transactionId] = billRecord;
    saveTxLog(txLog);

    return { duplicate: false, bill: billRecord };
  }

  function resetDemoData() {
    localStorage.removeItem(KEYS.MEDICINES);
    localStorage.removeItem(KEYS.BILLS);
    localStorage.removeItem(KEYS.PRESCRIPTIONS);
    localStorage.removeItem(KEYS.TX_LOG);
    localStorage.removeItem(KEYS.SEEDED);
    if (global.MediSphere && global.MediSphere.seed) {
      global.MediSphere.seed.ensureSeeded();
    }
  }

  global.MediSphere = global.MediSphere || {};
  global.MediSphere.storage = {
    KEYS,
    getSession,
    setSession,
    clearSession,
    requireAuth,
    getMedicines,
    saveMedicines,
    getBills,
    saveBills,
    getPrescriptions,
    savePrescriptions,
    commitBillTransaction,
    resetDemoData,
    uid,
    formatDateISO,
    formatDateTime,
    formatCurrency,
    escapeHTML,
  };
})(typeof window !== "undefined" ? window : globalThis);
