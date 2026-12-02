
document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const pageTitles = {
    dashboard: {
      title: "Dashboard",
      subtitle: "Ringkasan operasional IT"
    },
    computers: {
      title: "Komputer",
      subtitle: "Inventaris dan spesifikasi komputer"
    },
    printers: {
      title: "Printer",
      subtitle: "Inventaris perangkat printer"
    },
    "qr-generator": {
      title: "QR Generator",
      subtitle: "Pilih perangkat dan buat PDF stiker QR"
    },
    maintenance: {
      title: "Maintenance",
      subtitle: "Perawatan dan perbaikan perangkat"
    },
    "ink-request": {
      title: "Pengajuan Tinta",
      subtitle: "Perencanaan kebutuhan dan pembelian tinta"
    },
    connectivity: {
      title: "Evaluasi Perangkat",
      subtitle: "Analisis kelayakan komputer dan printer"
    },
    guide: {
      title: "Panduan",
      subtitle: "Petunjuk penggunaan GoJak TechOps"
    }
  };

  const navButtons = document.querySelectorAll("[data-page]");
  const sections = document.querySelectorAll(".page-section");

  let activePage = "dashboard";

  // Status proses keluar.
  let exitApproved = false;
  let exitBackStep = 0;

  // Pengaman Back Android.
  let dashboardCloseWatcher = null;
  let exitDialog = null;

  const currentHistoryState =
    window.history.state &&
    typeof window.history.state === "object"
      ? window.history.state
      : {};

  // Riwayat dasar Dashboard.
  window.history.replaceState(
    {
      ...currentHistoryState,
      techOpsPage: "dashboard",
      techOpsExitGuard: "base"
    },
    "",
    window.location.href
  );

  // Riwayat pengaman Dashboard.
  window.history.pushState(
    {
      ...window.history.state,
      techOpsPage: "dashboard",
      techOpsExitGuard: "sentinel"
    },
    "",
    window.location.href
  );

  const pageTitle = document.getElementById("pageTitle");
  const pageSubtitle = document.getElementById("pageSubtitle");
  const sidebar = document.getElementById("sidebar");
  const menuToggle = document.getElementById("menuToggle");
  const sidebarOverlay = document.getElementById("sidebarOverlay");
  const mobileQrButton = document.getElementById("mobileQrButton");

  function isAdmin() {
    return window.TechOpsAuth?.authenticated === true;
  }

  function requireAdmin(
    message = "Fitur ini hanya dapat digunakan Admin."
  ) {
    if (isAdmin()) return true;

    alert(message);
    return false;
  }

  // Pulihkan entri pengaman Dashboard.
  function restoreDashboardHistory() {
    const state =
      window.history.state &&
      typeof window.history.state === "object"
        ? window.history.state
        : {};

    if (state.techOpsExitGuard !== "sentinel") {
      window.history.pushState(
        {
          ...state,
          techOpsPage: "dashboard",
          techOpsExitGuard: "sentinel"
        },
        "",
        window.location.href
      );
    }
  }

  // Dialog konfirmasi keluar buatan aplikasi.
  function showExitDialog(onCancel, onConfirm) {
    if (exitDialog) return;

    const overlay = document.createElement("div");
    overlay.id = "techops-exit-dialog";

    overlay.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background: rgba(0, 0, 0, 0.58);
    `;

    const panel = document.createElement("div");

    panel.style.cssText = `
      width: 100%;
      max-width: 340px;
      padding: 24px;
      border-radius: 16px;
      background: var(--card-bg, #ffffff);
      color: var(--text-color, #222222);
      box-shadow: 0 12px 40px rgba(0,0,0,.25);
      font-family: inherit;
    `;

    const heading = document.createElement("div");
    heading.textContent = "Keluar dari GJOPS?";
    heading.style.cssText = `
      font-size: 18px;
      font-weight: 700;
      margin-bottom: 10px;
    `;

    const message = document.createElement("div");
    message.textContent =
      "Apakah Anda yakin ingin keluar dari GJOPS?";
    message.style.cssText = `
      font-size: 14px;
      line-height: 1.5;
      margin-bottom: 24px;
    `;

    const actions = document.createElement("div");
    actions.style.cssText = `
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    `;

    function createButton(label, primary) {
      const button = document.createElement("button");

      button.type = "button";
      button.textContent = label;

      button.style.cssText = `
        min-width: 82px;
        padding: 10px 16px;
        border: 0;
        border-radius: 8px;
        font: inherit;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        background: ${
          primary
            ? "var(--primary-color, #2563eb)"
            : "var(--button-secondary-bg, #e5e7eb)"
        };
        color: ${
          primary
            ? "#ffffff"
            : "var(--text-color, #222222)"
        };
      `;

      return button;
    }

    const cancelButton = createButton("Batal", false);
    const confirmButton = createButton("Oke", true);

    actions.append(cancelButton, confirmButton);
    panel.append(heading, message, actions);
    overlay.appendChild(panel);

    exitDialog = overlay;
    document.body.appendChild(overlay);

    cancelButton.addEventListener("click", () => {
      closeExitDialog();

      if (typeof onCancel === "function") {
        onCancel();
      }
    });

    confirmButton.addEventListener("click", () => {
      closeExitDialog();

      if (typeof onConfirm === "function") {
        onConfirm();
      }
    });
  }

  function closeExitDialog() {
    if (!exitDialog) return;

    exitDialog.remove();
    exitDialog = null;
  }

  // Keluar melalui dua tahap riwayat.
  function startExitSequence(fromCloseWatcher) {
    if (exitApproved) return;

    exitApproved = true;

    // CloseWatcher masih berada pada entri sentinel.
    // Fallback popstate sudah berada pada entri base.
    exitBackStep = fromCloseWatcher ? 1 : 2;

    window.history.back();
  }

  // Pengaman Back Android menggunakan CloseWatcher.
  function syncDashboardCloseWatcher() {
    if (activePage !== "dashboard") {
      if (dashboardCloseWatcher) {
        dashboardCloseWatcher.destroy();
        dashboardCloseWatcher = null;
      }

      return;
    }

    if (dashboardCloseWatcher) return;

    if (typeof window.CloseWatcher !== "function") {
      return;
    }

    try {
      const watcher = new window.CloseWatcher();

      dashboardCloseWatcher = watcher;

      watcher.addEventListener("cancel", event => {
        // Tahan permintaan Back dan tampilkan dialog aplikasi.
        event.preventDefault();

        showExitDialog(
          () => {
            // Interaksi tombol Batal memberikan aktivasi baru.
            watcher.destroy();

            if (dashboardCloseWatcher === watcher) {
              dashboardCloseWatcher = null;
            }

            restoreDashboardHistory();
            syncDashboardCloseWatcher();
          },

          () => {
            watcher.destroy();

            if (dashboardCloseWatcher === watcher) {
              dashboardCloseWatcher = null;
            }

            startExitSequence(true);
          }
        );
      });

      watcher.addEventListener("close", () => {
        if (dashboardCloseWatcher === watcher) {
          dashboardCloseWatcher = null;
        }

        // Jika permintaan Back berikutnya melewati cancel,
        // lanjutkan proses keluar secara normal.
        if (exitDialog) {
          closeExitDialog();
        }

        startExitSequence(true);
      });

    } catch (error) {
      dashboardCloseWatcher = null;

      console.warn(
        "CloseWatcher tidak tersedia:",
        error
      );
    }
  }

  // Tampilkan/sembunyikan elemen khusus Admin.
  function refreshAdminUI() {
    const authenticated = isAdmin();

    document.querySelectorAll("[data-admin-only]").forEach(element => {
      element.hidden = !authenticated;
      element.setAttribute("aria-hidden", String(!authenticated));
    });

    document.querySelectorAll("[data-admin-action]").forEach(element => {
      element.setAttribute(
        "aria-disabled",
        String(!authenticated)
      );
    });

    document.dispatchEvent(
      new CustomEvent("techops:admin-ui-updated", {
        detail: { authenticated }
      })
    );

    // Jangan biarkan halaman khusus Admin tetap terbuka setelah logout.
    if (
      !authenticated &&
      ["qr-generator", "ink-request"].includes(activePage)
    ) {
      navigateTo("dashboard", { replaceHistory: true });
    }
  }

  function navigateTo(page, options = {}) {
    if (!pageTitles[page]) return;

    if (
      page === "qr-generator" &&
      !requireAdmin("QR Generator hanya dapat digunakan Admin.")
    ) {
      return;
    }

    if (
      page === "ink-request" &&
      !requireAdmin("Pengajuan Tinta hanya dapat digunakan Admin.")
    ) {
      return;
    }

    if (page === activePage) return;

    const currentState =
      window.history.state &&
      typeof window.history.state === "object"
        ? window.history.state
        : {};

    if (options.replaceHistory) {
      window.history.replaceState(
        { ...currentState, techOpsPage: page },
        "",
        window.location.href
      );
    } else if (!options.fromHistory) {
      window.history.pushState(
        { ...currentState, techOpsPage: page },
        "",
        window.location.href
      );
    }

    activePage = page;

    syncDashboardCloseWatcher();

    sections.forEach(section => {
      section.classList.toggle(
        "active",
        section.id === `page-${page}`
      );
    });

    navButtons.forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.page === page
      );
    });

    if (pageTitle) {
      pageTitle.textContent = pageTitles[page].title;
    }

    if (pageSubtitle) {
      pageSubtitle.textContent = pageTitles[page].subtitle;
    }

    closeSidebar();

    document.dispatchEvent(
      new CustomEvent("techops:pagechange", {
        detail: { page: activePage }
      })
    );

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  function closeSidebar() {
    sidebar?.classList.remove("open");
    sidebarOverlay?.classList.remove("show");
    menuToggle?.setAttribute("aria-expanded", "false");
  }

  // Sinkronisasi navigasi Back dan Forward.
  window.addEventListener("popstate", event => {

    // Proses keluar yang sudah disetujui.
    if (exitApproved) {
      if (exitBackStep === 1) {
        exitBackStep = 2;
        window.history.back();
      }

      return;
    }

    let page = event.state?.techOpsPage;

    const isDashboardExit =
      activePage === "dashboard" &&
      (
        !pageTitles[page] ||
        (
          page === "dashboard" &&
          event.state?.techOpsExitGuard !== "sentinel"
        )
      );

    // Jalur cadangan jika CloseWatcher tidak menangani Back.
    if (isDashboardExit) {
      showExitDialog(
        () => {
          restoreDashboardHistory();
          syncDashboardCloseWatcher();
        },

        () => {
          startExitSequence(false);
        }
      );

      return;
    }

    if (!pageTitles[page]) {
      page = "dashboard";
    }

    if (
      !isAdmin() &&
      ["qr-generator", "ink-request"].includes(page)
    ) {
      const currentState =
        window.history.state &&
        typeof window.history.state === "object"
          ? window.history.state
          : {};

      window.history.replaceState(
        {
          ...currentState,
          techOpsPage: "dashboard"
        },
        "",
        window.location.href
      );

      page = "dashboard";
    }

    navigateTo(page, { fromHistory: true });
  });

  // Navigasi halaman.
  navButtons.forEach(button => {
    button.addEventListener("click", () => {
      navigateTo(button.dataset.page);
    });
  });

  // Sidebar mobile.
  menuToggle?.addEventListener("click", () => {
    const opened = sidebar?.classList.toggle("open");

    sidebarOverlay?.classList.toggle("show", !!opened);
    menuToggle.setAttribute("aria-expanded", String(!!opened));
  });

  sidebarOverlay?.addEventListener("click", closeSidebar);

  document.addEventListener("click", event => {
    if (
      window.innerWidth <= 760 &&
      sidebar?.classList.contains("open") &&
      !sidebar.contains(event.target) &&
      !menuToggle?.contains(event.target)
    ) {
      closeSidebar();
    }
  });

  // Pengaman aksi Admin melalui event delegation.
  document.addEventListener("click", event => {
    const action = event.target.closest("[data-admin-action]");

    if (!action) return;

    if (!requireAdmin()) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  document.addEventListener("submit", event => {
    const form = event.target.closest("[data-admin-action]");

    if (!form) return;

    if (!requireAdmin()) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  // Tombol QR tengah untuk publik dan Admin.
  mobileQrButton?.addEventListener("click", () => {
    if (window.MaintenancePage?.openScanner) {
      window.MaintenancePage.openScanner();
      return;
    }

    alert("Modul QR belum siap. Silakan muat ulang halaman.");
  });

  // Perbarui tampilan saat status autentikasi berubah.
  document.addEventListener("techops:authchange", refreshAdminUI);

  // API navigasi dan proteksi untuk modul lain.
  window.TechOps = {
    navigateTo,
    getActivePage: () => activePage,
    isAdmin,
    requireAdmin,
    refreshAdminUI
  };

  // Sinkronisasi tampilan awal.
  refreshAdminUI();
  syncDashboardCloseWatcher();
});
