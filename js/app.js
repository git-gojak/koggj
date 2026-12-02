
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
  let exitApproved = false;
  let dashboardCloseWatcher = null;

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

  // Riwayat pengaman untuk konfirmasi keluar.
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

  function requireAdmin(message = "Fitur ini hanya dapat digunakan Admin.") {
    if (isAdmin()) return true;

    alert(message);
    return false;
  }

  // Pengaman Back Android melalui CloseWatcher.
  function syncDashboardCloseWatcher() {
    if (typeof window.CloseWatcher !== "function") {
      return;
    }

    if (activePage !== "dashboard") {
      if (dashboardCloseWatcher) {
        dashboardCloseWatcher.destroy();
        dashboardCloseWatcher = null;
      }

      return;
    }

    if (dashboardCloseWatcher) return;

    try {
      const watcher = new window.CloseWatcher();

      dashboardCloseWatcher = watcher;

      watcher.addEventListener("cancel", event => {
        // Konfirmasi harus dijalankan langsung saat Back diterima.
        // Jika Batal, batalkan event agar aplikasi tetap terbuka.
        const confirmExit = window.confirm(
          "Apakah Anda yakin ingin keluar dari GJOPS?"
        );

        if (!confirmExit) {
          event.preventDefault();
        }
      });

      watcher.addEventListener("close", () => {
        dashboardCloseWatcher = null;
        exitApproved = true;

        // Lewati entri sentinel dan base Dashboard.
        window.history.go(-2);
      });

    } catch (error) {
      dashboardCloseWatcher = null;

      console.warn(
        "CloseWatcher tidak dapat diaktifkan:",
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

    // Aktifkan pengaman hanya saat berada di Dashboard.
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

  // Sinkronisasi navigasi browser Back dan Forward.
  window.addEventListener("popstate", event => {
    if (exitApproved) return;

    let page = event.state?.techOpsPage;

    // CloseWatcher menangani permintaan keluar jika tersedia.
    // Popstate hanya menjadi pengaman cadangan.
    const useCloseWatcher =
      typeof window.CloseWatcher === "function";

    const isDashboardExit =
      activePage === "dashboard" &&
      (
        !pageTitles[page] ||
        (
          page === "dashboard" &&
          event.state?.techOpsExitGuard !== "sentinel"
        )
      );

    if (!useCloseWatcher && isDashboardExit) {
      const confirmExit = window.confirm(
        "Apakah Anda yakin ingin keluar dari GJOPS?"
      );

      if (confirmExit) {
        exitApproved = true;

        // Lanjutkan Back keluar dari entri dasar.
        window.history.back();
        return;
      }

      // Batal: pulihkan pengaman Back.
      const currentState =
        window.history.state &&
        typeof window.history.state === "object"
          ? window.history.state
          : {};

      window.history.pushState(
        {
          ...currentState,
          techOpsPage: "dashboard",
          techOpsExitGuard: "sentinel"
        },
        "",
        window.location.href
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
  // Berlaku juga untuk tombol yang dibuat dinamis oleh modul.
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
