(function (global) {
  "use strict";

  const NAV_ITEMS = [
    { key: "dashboard", label: "Dashboard" },
    { key: "billing", label: "New Billing" },
    { key: "history", label: "Billing History" },
    { key: "stock", label: "Stock Details" },
    { key: "add-medicine", label: "Add Medicine" },
    { key: "expiry", label: "Expiry Management" },
    { key: "lowstock", label: "Low Stock" },
    { key: "prescriptions", label: "Prescriptions" },
  ];

  let currentView = "dashboard";

  function toast(message, type = "success") {
    let root = document.getElementById("toast-container");
    if (!root) {
      root = document.createElement("div");
      root.id = "toast-container";
      root.className = "toast-container";
      document.body.appendChild(root);
    }
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    root.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3600);
  }

  function confirmDialog({ title, message, confirmText = "Confirm", onConfirm }) {
    const existing = document.getElementById("confirm-modal-root");
    if (existing) existing.remove();

    const modal = document.createElement("div");
    modal.id = "confirm-modal-root";
    modal.className = "modal-backdrop";
    modal.innerHTML = `
      <div class="modal-card narrow" role="dialog" aria-modal="true" aria-label="${global.MediSphere.storage.escapeHTML(title)}">
        <div class="modal-header">
          <h3>${global.MediSphere.storage.escapeHTML(title)}</h3>
          <button type="button" class="btn btn-outline btn-sm" id="cd-close">Close</button>
        </div>
        <p style="margin:0 0 18px;color:var(--text-muted);">${global.MediSphere.storage.escapeHTML(message)}</p>
        <div style="display:flex;justify-content:flex-end;gap:10px;">
          <button type="button" class="btn btn-outline" id="cd-cancel">Cancel</button>
          <button type="button" class="btn btn-primary" id="cd-confirm">${global.MediSphere.storage.escapeHTML(confirmText)}</button>
        </div>
      </div>
    `;

    const close = () => modal.remove();
    modal.querySelector("#cd-close").addEventListener("click", close);
    modal.querySelector("#cd-cancel").addEventListener("click", close);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });
    modal.querySelector("#cd-confirm").addEventListener("click", () => {
      close();
      if (typeof onConfirm === "function") onConfirm();
    });

    document.body.appendChild(modal);
  }

  function updateNavActiveStates(viewKey) {
    document.querySelectorAll("[data-nav]").forEach((el) => {
      el.classList.toggle("active", el.dataset.nav === viewKey);
    });
  }

  function navigate(viewKey, params) {
    currentView = viewKey;
    updateNavActiveStates(viewKey);

    const dropdownMenu = document.getElementById("pharmacy-dropdown-menu");
    if (dropdownMenu) dropdownMenu.classList.remove("open");

    const main = document.getElementById("app-main");
    if (!main) return;

    const views = global.MediSphere.views;
    if (viewKey === "add-medicine") {
      views.stock.render(main, { openAdd: true });
      return;
    }
    if (views[viewKey] && typeof views[viewKey].render === "function") {
      views[viewKey].render(main, params);
    } else {
      views.dashboard.render(main, params);
    }
  }

  function init() {
    const { storage, seed } = global.MediSphere;
    const session = storage.requireAuth();
    if (!session) return;

    seed.ensureSeeded();

    const staffEl = document.getElementById("staff-display-name");
    if (staffEl) {
      staffEl.textContent = `${session.displayName} (${session.role})`;
    }

    const menuEl = document.getElementById("pharmacy-dropdown-menu");
    const menuBtn = document.getElementById("pharmacy-dropdown-btn");
    if (menuEl && menuBtn) {
      menuEl.innerHTML = NAV_ITEMS.map(
        (item) => `
          <button type="button" class="nav-menu-item" data-nav="${item.key}">
            <span>${item.label}</span>
          </button>
        `
      ).join("");

      menuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const isOpen = menuEl.classList.toggle("open");
        menuBtn.setAttribute("aria-expanded", String(isOpen));
      });

      document.addEventListener("click", () => {
        menuEl.classList.remove("open");
        menuBtn.setAttribute("aria-expanded", "false");
      });
    }

    document.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.dataset.nav));
    });

    const resetBtn = document.getElementById("btn-reset-demo");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        confirmDialog({
          title: "Reset Demo Data",
          message: "Restore the 32 sample medicines, batches, paper prescriptions, and sample billing history to defaults?",
          confirmText: "Reset Data",
          onConfirm: () => {
            storage.resetDemoData();
            toast("Sample pharmacy data restored.", "success");
            navigate("dashboard");
          },
        });
      });
    }

    const logoutBtn = document.getElementById("btn-logout");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        confirmDialog({
          title: "Sign Out",
          message: "Sign out of the Swetha Medicals Pharmacy Counter?",
          confirmText: "Logout",
          onConfirm: () => {
            storage.clearSession();
            window.location.href = "login.html";
          },
        });
      });
    }

    navigate("dashboard");
  }

  global.MediSphere = global.MediSphere || {};
  global.MediSphere.app = {
    navigate,
    toast,
    confirmDialog,
    getCurrentView: () => currentView,
  };

  document.addEventListener("DOMContentLoaded", init);
})(typeof window !== "undefined" ? window : globalThis);
