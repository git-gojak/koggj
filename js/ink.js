
/* =========================================================
   GOJAK TECHOPS — PENGAJUAN TINTA
   Repository : git-gojak/techops-ui

   - Admin only
   - Data dari API printers.list
   - Printer Arsip tidak dihitung
   - Satu Unit + Tipe Tinta = satu baris
   - BK 2 botol, C/M/Y masing-masing 1 botol
   - Pembelian dibagi menjadi 3 tahap
   - Export Excel 3 sheet
   - Menggunakan CSS bawaan TechOps UI
   - Tidak mengubah database
   ========================================================= */

(function () {
  "use strict";

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const COLORS = ["BK", "C", "M", "Y"];

  const STAGE_NAMES = [
    "Tahap 1",
    "Tahap 2",
    "Tahap 3"
  ];

  const PRICES = {
    "001": {
      BK: 225000,
      C: 110000,
      M: 110000,
      Y: 110000
    },

    "003": {
      BK: 110000,
      C: 110000,
      M: 110000,
      Y: 110000
    },

    "664": {
      BK: 100000,
      C: 100000,
      M: 100000,
      Y: 100000
    }
  };

  const state = {
    data: null,
    loading: false,
    lastUpdated: null
  };

  // =======================================================
  // UTILITAS
  // =======================================================

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function formatNumber(value) {
    return new Intl.NumberFormat("id-ID").format(
      Number(value) || 0
    );
  }

  function formatMoney(value) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(Number(value) || 0);
  }

  function formatDate(value) {
    if (!value) return "-";

    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(value);
  }

   function isAdmin() {
  return window.TechOpsAPI?.isAuthenticated() === true;
}
  function getRoot() {
    return $("#inkRequestRoot");
  }

  function refreshIcons() {
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function toast(message) {
    const region = $("#toastRegion");

    if (!region) {
      alert(message);
      return;
    }

    const node = document.createElement("div");
    node.className = "toast";
    node.textContent = message;

    region.appendChild(node);

    setTimeout(() => node.remove(), 3500);
  }

  // =======================================================
  // NORMALISASI DATA
  // =======================================================

  function normalizeType(value) {
    const matches = [
      ...new Set(
        String(value || "").match(/\b001\b|\b003\b|\b664\b/g) || []
      )
    ];

    return matches.length === 1 ? matches[0] : "";
  }

  function isArchived(printer) {
    return String(printer.status || "")
      .trim()
      .toLowerCase() === "arsip";
  }

  function getUnit(printer) {
    return String(printer.unit || "").trim();
  }

  // =======================================================
  // PERHITUNGAN KEBUTUHAN
  // =======================================================

  function calculate(printers) {
    const groups = new Map();
    const unsupported = [];

    const activePrinters = printers.filter(
      printer => !isArchived(printer)
    );

    activePrinters.forEach(printer => {
      const unit = getUnit(printer);
      const type = normalizeType(printer.tinta);

      if (!unit || !type) {
        unsupported.push({
          unit: unit || "(Unit kosong)",
          serial: printer.serial || "-",
          tinta: printer.tinta || "(Tipe tinta tidak dikenali)"
        });

        return;
      }

      const key = `${unit}||${type}`;

      if (!groups.has(key)) {
        groups.set(key, {
          unit,
          type,
          printers: 0,

          quantities: {
            BK: 0,
            C: 0,
            M: 0,
            Y: 0
          },

          stages: [
            { BK: 0, C: 0, M: 0, Y: 0 },
            { BK: 0, C: 0, M: 0, Y: 0 },
            { BK: 0, C: 0, M: 0, Y: 0 }
          ]
        });
      }

      const row = groups.get(key);

      row.printers++;

      // Kebutuhan per printer:
      // BK = 2 botol
      // C  = 1 botol
      // M  = 1 botol
      // Y  = 1 botol

      row.quantities.BK += 2;
      row.quantities.C += 1;
      row.quantities.M += 1;
      row.quantities.Y += 1;
    });

    const rows = [...groups.values()].sort((a, b) =>
      a.unit.localeCompare(b.unit, "id") ||
      a.type.localeCompare(b.type)
    );

    // =====================================================
    // PEMBAGIAN 3 TAHAP
    // =====================================================

    const stageTotals = [0, 0, 0];

    rows.forEach(row => {
      COLORS.forEach(color => {
        const price = PRICES[row.type][color];

        for (let i = 0; i < row.quantities[color]; i++) {
          let selectedStage = 0;

          for (let j = 1; j < 3; j++) {
            if (
              stageTotals[j] <
              stageTotals[selectedStage]
            ) {
              selectedStage = j;
            }
          }

          row.stages[selectedStage][color]++;
          stageTotals[selectedStage] += price;
        }
      });
    });

    // =====================================================
    // REKAP TIPE TINTA
    // =====================================================

    const summaryMap = new Map();

    rows.forEach(row => {
      if (!summaryMap.has(row.type)) {
        summaryMap.set(row.type, {
          type: row.type,
          printers: 0,

          quantities: {
            BK: 0,
            C: 0,
            M: 0,
            Y: 0
          },

          total: 0
        });
      }

      const summary = summaryMap.get(row.type);

      summary.printers += row.printers;

      COLORS.forEach(color => {
        const qty = row.quantities[color];

        summary.quantities[color] += qty;

        summary.total +=
          qty * PRICES[row.type][color];
      });
    });

    const typeSummary = [...summaryMap.values()].sort(
      (a, b) => a.type.localeCompare(b.type)
    );

    const totalBottles = rows.reduce((total, row) => {
      return total + COLORS.reduce(
        (sum, color) => sum + row.quantities[color],
        0
      );
    }, 0);

    const totalCost = typeSummary.reduce(
      (sum, item) => sum + item.total,
      0
    );

    return {
      rows,
      typeSummary,
      unsupported,
      activeCount: activePrinters.length,
      countedPrinters: rows.reduce(
        (sum, row) => sum + row.printers,
        0
      ),
      totalBottles,
      totalCost,
      stageTotals
    };
  }

  // =======================================================
  // AMBIL DATA DARI API YANG SUDAH ADA
  // =======================================================

  async function loadData() {
    const printers = await window.TechOpsAPI.get(
  "printers.list",
  {
    includeArchived: true
  }
);

if (!Array.isArray(printers)) {
  throw new Error("Data printer tidak berbentuk daftar.");
}
    state.data = calculate(printers);
    state.lastUpdated = new Date();

    return state.data;
  }

  // =======================================================
  // TAMPILAN AKSES ADMIN
  // =======================================================

  function renderAccessDenied() {
    const root = getRoot();

    if (!root) return;

    root.innerHTML = `
      <div class="page-placeholder">
        <span class="placeholder-icon">
          <i data-lucide="lock"></i>
        </span>

        <h2>Akses Admin diperlukan</h2>

        <p>
          Silakan login Admin untuk membuka Pengajuan Tinta.
        </p>

        <button
          class="inventory-button inventory-primary"
          id="inkOpenLogin"
          type="button">
          Login Admin
        </button>
      </div>
    `;

    $("#inkOpenLogin", root)?.addEventListener("click", () => {
      $("#profileButton")?.click();
    });

    refreshIcons();
  }

  // =======================================================
  // TAMPILAN HALAMAN
  // =======================================================

  function render() {
    const root = getRoot();

    if (!root) return;

    if (!isAdmin()) {
      renderAccessDenied();
      return;
    }

    root.innerHTML = `
      <div class="inventory-page">

        <div class="inventory-heading">
          <div>
            <div class="inventory-eyebrow">
              PROCUREMENT
            </div>

            <h2>Pengajuan Tinta</h2>

            <p>
              Perencanaan kebutuhan dan pembelian tinta printer.
            </p>
          </div>

          <button
            class="inventory-button"
            id="inkRefreshButton"
            type="button">
            <i data-lucide="refresh-cw"></i>
            Perbarui Data
          </button>
        </div>

        <div class="inventory-footer">
          <span id="inkLastUpdated">
            Memuat data printer...
          </span>
        </div>

        <div id="inkResults">
          <div class="maintenance-loading">
            Menghitung kebutuhan tinta...
          </div>
        </div>

      </div>
    `;

    $("#inkRefreshButton", root)?.addEventListener(
      "click",
      refresh
    );

    refreshIcons();

    refresh();
  }

  // =======================================================
  // HITUNG TOTAL TAHAP
  // =======================================================

  function getStageTotals(rows) {
    const totals = [0, 0, 0];

    rows.forEach(row => {
      row.stages.forEach((stage, index) => {
        totals[index] += COLORS.reduce(
          (sum, color) =>
            sum + stage[color] * PRICES[row.type][color],
          0
        );
      });
    });

    return totals;
  }

  function getRowCost(row) {
    return COLORS.reduce(
      (sum, color) =>
        sum + row.quantities[color] * PRICES[row.type][color],
      0
    );
  }

  function getRowBottleCount(row) {
    return COLORS.reduce(
      (sum, color) => sum + row.quantities[color],
      0
    );
  }

  // =======================================================
  // TAMPILKAN HASIL
  // =======================================================

  function renderResults(data) {
    const root = $("#inkResults");

    if (!root) return;

    const detailRows = data.rows.map(row => `
      <tr>
        <td>${escapeHTML(row.unit)}</td>
        <td><strong>${row.type}</strong></td>
        <td>${formatNumber(row.printers)}</td>

        ${COLORS.map(color => `
          <td>${formatNumber(row.quantities[color])}</td>
        `).join("")}

        <td>${formatNumber(getRowBottleCount(row))}</td>
        <td><strong>${formatMoney(getRowCost(row))}</strong></td>
      </tr>
    `).join("");

    const summaryRows = data.typeSummary.map(item => `
      <tr>
        <td><strong>${item.type}</strong></td>
        <td>${formatNumber(item.printers)}</td>

        ${COLORS.map(color => `
          <td>${formatNumber(item.quantities[color])}</td>
        `).join("")}

        <td>${formatNumber(
          COLORS.reduce(
            (sum, color) => sum + item.quantities[color],
            0
          )
        )}</td>

        <td><strong>${formatMoney(item.total)}</strong></td>
      </tr>
    `).join("");

    const stageRows = data.rows.map(row => `
      <tr>
        <td>${escapeHTML(row.unit)}</td>
        <td>${row.type}</td>

        ${row.stages.map(stage => `
          ${COLORS.map(color => `
            <td>${formatNumber(stage[color])}</td>
          `).join("")}

          <td>
            ${formatMoney(
              COLORS.reduce(
                (sum, color) =>
                  sum + stage[color] * PRICES[row.type][color],
                0
              )
            )}
          </td>
        `).join("")}
      </tr>
    `).join("");

    const stageTotals = getStageTotals(data.rows);

    const unsupportedRows = data.unsupported.map(item => `
      <tr>
        <td>${escapeHTML(item.unit)}</td>
        <td>${escapeHTML(item.serial)}</td>
        <td>${escapeHTML(item.tinta)}</td>
      </tr>
    `).join("");

    root.innerHTML = `
      <!-- RINGKASAN -->

      <div class="dashboard-grid">

        <article class="stat-card">
          <div class="stat-icon teal">
            <i data-lucide="printer"></i>
          </div>

          <div class="stat-info">
            <span>Printer Aktif</span>
            <strong>${formatNumber(data.activeCount)}</strong>
            <small>Di luar printer arsip</small>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon blue">
            <i data-lucide="package"></i>
          </div>

          <div class="stat-info">
            <span>Total Botol</span>
            <strong>${formatNumber(data.totalBottles)}</strong>
            <small>Kebutuhan keseluruhan</small>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon green">
            <i data-lucide="wallet"></i>
          </div>

          <div class="stat-info">
            <span>Total Anggaran</span>
            <strong>${formatMoney(data.totalCost)}</strong>
            <small>Harga sesuai tipe tinta</small>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon purple">
            <i data-lucide="alert-circle"></i>
          </div>

          <div class="stat-info">
            <span>Perlu Diperiksa</span>
            <strong>${formatNumber(data.unsupported.length)}</strong>
            <small>Data unit atau tipe tinta</small>
          </div>
        </article>

      </div>

      <!-- A. RINCIAN -->

      <section class="glass-card" style="margin-top:18px;padding:20px">

        <div class="card-heading">
          <h3>A. Rincian Pengajuan per Unit</h3>
          <p>
            Satu unit dan satu tipe tinta ditampilkan dalam satu baris.
          </p>
        </div>

        <div class="inventory-table-wrap">

          <table class="inventory-table">

            <thead>
              <tr>
                <th>Unit</th>
                <th>Tipe</th>
                <th>Printer</th>
                <th>BK</th>
                <th>C</th>
                <th>M</th>
                <th>Y</th>
                <th>Total Botol</th>
                <th>Total Biaya</th>
              </tr>
            </thead>

            <tbody>
              ${detailRows || `
                <tr>
                  <td colspan="9">Belum ada data printer aktif.</td>
                </tr>
              `}
            </tbody>

          </table>

        </div>

      </section>

      <!-- B. REKAPITULASI -->

      <section class="glass-card" style="margin-top:18px;padding:20px">

        <div class="card-heading">
          <h3>B. Rekapitulasi Berdasarkan Tipe Tinta</h3>
          <p>
            001 BK Rp225.000; 001/003 lainnya Rp110.000;
            664 seluruh warna Rp100.000.
          </p>
        </div>

        <div class="inventory-table-wrap">

          <table class="inventory-table">

            <thead>
              <tr>
                <th>Tipe</th>
                <th>Printer</th>
                <th>BK</th>
                <th>C</th>
                <th>M</th>
                <th>Y</th>
                <th>Total Botol</th>
                <th>Total Biaya</th>
              </tr>
            </thead>

            <tbody>
              ${summaryRows || ""}
            </tbody>

          </table>

        </div>

      </section>

      <!-- C. PEMBAGIAN TAHAP -->

      <section class="glass-card" style="margin-top:18px;padding:20px">

        <div class="card-heading">
          <h3>C. Rencana Pembelian Tiga Tahap</h3>
          <p>
            Pembagian botol utuh dengan nilai anggaran
            sedekat mungkin.
          </p>
        </div>

        <div class="inventory-table-wrap">

          <table class="inventory-table">

            <thead>

              <tr>
                <th rowspan="2">Unit</th>
                <th rowspan="2">Tipe</th>

                ${STAGE_NAMES.map(name => `
                  <th colspan="5">${name}</th>
                `).join("")}
              </tr>

              <tr>
                ${STAGE_NAMES.map(() => `
                  <th>BK</th>
                  <th>C</th>
                  <th>M</th>
                  <th>Y</th>
                  <th>Biaya</th>
                `).join("")}
              </tr>

            </thead>

            <tbody>
              ${stageRows || ""}
            </tbody>

          </table>

        </div>

        <div class="dashboard-grid" style="margin-top:18px">

          ${stageTotals.map((total, index) => `
            <article class="stat-card">
              <div class="stat-icon blue">
                <i data-lucide="shopping-cart"></i>
              </div>

              <div class="stat-info">
                <span>${STAGE_NAMES[index]}</span>
                <strong>${formatMoney(total)}</strong>
                <small>
                  ${data.totalCost
                    ? (total / data.totalCost * 100).toFixed(2).replace(".", ",") + "%"
                    : "0%"} dari total anggaran
                </small>
              </div>
            </article>
          `).join("")}

        </div>

        <div class="inventory-summary">
          Pembagian menggunakan botol utuh. Nilai tiap tahap
          diupayakan mendekati sepertiga dari total anggaran.
        </div>

      </section>

      <!-- DATA TIDAK TERHITUNG -->

      ${data.unsupported.length ? `

        <section class="glass-card" style="margin-top:18px;padding:20px">

          <div class="card-heading">
            <h3>Data Printer yang Perlu Diperiksa</h3>
            <p>
              Printer ini belum dimasukkan ke dalam perhitungan.
            </p>
          </div>

          <div class="inventory-table-wrap">

            <table class="inventory-table">

              <thead>
                <tr>
                  <th>Unit</th>
                  <th>Serial</th>
                  <th>Tipe Tinta</th>
                </tr>
              </thead>

              <tbody>
                ${unsupportedRows}
              </tbody>

            </table>

          </div>

        </section>

      ` : ""}

      <!-- EXPORT EXCEL -->

      <section class="glass-card" style="margin-top:18px;padding:20px">

        <div class="card-heading">
          <h3>Unduh Hasil Pengajuan</h3>
          <p>
            File Excel berisi rincian, rekapitulasi,
            dan rencana pembelian tiga tahap.
          </p>
        </div>

        <button
          class="inventory-button inventory-primary"
          id="inkExportButton"
          type="button">

          <i data-lucide="file-spreadsheet"></i>
          Unduh Excel (.xlsx)

        </button>

      </section>
    `;

    $("#inkExportButton", root)?.addEventListener(
      "click",
      exportExcel
    );

    refreshIcons();
  }

  // =======================================================
  // REFRESH DATA
  // =======================================================

  async function refresh() {
    if (!isAdmin()) {
      renderAccessDenied();
      return;
    }

    if (state.loading) return;

    state.loading = true;

    const button = $("#inkRefreshButton");
    const results = $("#inkResults");

    if (button) button.disabled = true;

    if (results && !state.data) {
      results.innerHTML = `
        <div class="maintenance-loading">
          Mengambil data printer...
        </div>
      `;
    }

    try {
      const data = await loadData();

      const updated = $("#inkLastUpdated");

      if (updated) {
        updated.textContent =
          "Data diperbarui: " + formatDate(state.lastUpdated);
      }

      renderResults(data);

    } catch (error) {
      console.error("Pengajuan Tinta:", error);

      if (results) {
        results.innerHTML = `
          <div class="maintenance-load-error">
            <strong>Gagal memuat data printer.</strong>
            <span>${escapeHTML(error.message || error)}</span>

            <button
              class="inventory-button"
              id="inkRetryButton"
              type="button">
              Coba Lagi
            </button>
          </div>
        `;

        $("#inkRetryButton", results)?.addEventListener(
          "click",
          refresh
        );
      }

    } finally {
      state.loading = false;

      const currentButton = $("#inkRefreshButton");

      if (currentButton) {
        currentButton.disabled = false;
      }
    }
  }

  // =======================================================
  // EXCEL HELPERS
  // =======================================================

  function styleExcelHeader(row) {
    row.height = 25;

    row.eachCell(cell => {
      cell.font = {
        bold: true,
        color: { argb: "FFFFFFFF" },
        size: 10
      };

      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF1E3A5F" }
      };

      cell.alignment = {
        horizontal: "center",
        vertical: "middle",
        wrapText: true
      };

      cell.border = {
        bottom: {
          style: "thin",
          color: { argb: "FFCBD5E1" }
        }
      };
    });
  }

  function prepareExcelSheet(sheet, title, columnCount) {
    sheet.mergeCells(
      1, 1, 1, columnCount
    );

    const titleCell = sheet.getCell(1, 1);

    titleCell.value = title;
    titleCell.font = {
      bold: true,
      size: 15,
      color: { argb: "FF1E3A5F" }
    };

    titleCell.alignment = {
      horizontal: "center",
      vertical: "middle"
    };

    sheet.mergeCells(
      2, 1, 2, columnCount
    );

    sheet.getCell(2, 1).value =
      "GoJak TechOps | " +
      new Intl.DateTimeFormat("id-ID", {
        dateStyle: "long",
        timeStyle: "short"
      }).format(new Date());

    sheet.getCell(2, 1).font = {
      italic: true,
      color: { argb: "FF64748B" },
      size: 9
    };

    sheet.getRow(4).height = 32;
    sheet.views = [
      { state: "frozen", ySplit: 4 }
    ];
  }

  function styleExcelBody(sheet, headerRow = 4) {
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber <= headerRow) return;

      row.eachCell(cell => {
        cell.alignment = {
          vertical: "middle"
        };

        cell.border = {
          bottom: {
            style: "hair",
            color: { argb: "FFE2E8F0" }
          }
        };
      });
    });
  }

  function addExcelTotal(sheet, values) {
    const row = sheet.addRow(values);

    row.font = { bold: true };

    row.eachCell(cell => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE8F0FA" }
      };

      cell.border = {
        top: {
          style: "thin",
          color: { argb: "FF64748B" }
        }
      };
    });

    return row;
  }

  // =======================================================
  // EXPORT EXCEL
  // =======================================================

  async function exportExcel() {
    if (!state.data || state.loading) return;

    if (!window.ExcelJS) {
      alert(
        "ExcelJS belum tersedia. Periksa koneksi internet " +
        "kemudian muat ulang aplikasi."
      );
      return;
    }

    const button = $("#inkExportButton");

    if (button) {
      button.disabled = true;
      button.textContent = "Menyiapkan Excel...";
    }

    try {
      const data = state.data;

      const workbook = new ExcelJS.Workbook();

      workbook.creator = "GoJak TechOps";
      workbook.title = "Pengajuan Tinta GoJak TechOps";
      workbook.subject = "Rincian kebutuhan tinta printer";
      workbook.created = new Date();

      // ===================================================
      // SHEET 1 — RINCIAN PENGAJUAN
      // ===================================================

      const detail = workbook.addWorksheet("01 Rincian");

      const detailHeaders = [
        "Unit",
        "Tipe",
        "Jumlah Printer",
        "BK Qty",
        "Harga BK",
        "Subtotal BK",
        "C Qty",
        "Harga C",
        "Subtotal C",
        "M Qty",
        "Harga M",
        "Subtotal M",
        "Y Qty",
        "Harga Y",
        "Subtotal Y",
        "Total Botol",
        "Total Biaya"
      ];

      prepareExcelSheet(
        detail,
        "RINCIAN PENGAJUAN TINTA",
        detailHeaders.length
      );

      detail.addRow([]);
      detail.addRow(detailHeaders);

      styleExcelHeader(detail.getRow(4));

      data.rows.forEach(row => {
        const bk = row.quantities.BK;
        const c = row.quantities.C;
        const m = row.quantities.M;
        const y = row.quantities.Y;

        detail.addRow([
          row.unit,
          row.type,
          row.printers,
          bk,
          PRICES[row.type].BK,
          bk * PRICES[row.type].BK,
          c,
          PRICES[row.type].C,
          c * PRICES[row.type].C,
          m,
          PRICES[row.type].M,
          m * PRICES[row.type].M,
          y,
          PRICES[row.type].Y,
          y * PRICES[row.type].Y,
          getRowBottleCount(row),
          getRowCost(row)
        ]);
      });

      const detailTotal = [
        "TOTAL",
        "",
        data.countedPrinters,
        0, "", 0,
        0, "", 0,
        0, "", 0,
        0, "", 0,
        data.totalBottles,
        data.totalCost
      ];

      COLORS.forEach((color, index) => {
        const qtyColumn = [3, 6, 9, 12][index];
        const subColumn = [5, 8, 11, 14][index];

        detailTotal[qtyColumn] = data.rows.reduce(
          (sum, row) => sum + row.quantities[color],
          0
        );

        detailTotal[subColumn] = data.rows.reduce(
          (sum, row) =>
            sum + row.quantities[color] * PRICES[row.type][color],
          0
        );
      });

      addExcelTotal(detail, detailTotal);

      detail.columns = [
        { width: 22 },
        { width: 10 },
        { width: 15 },
        { width: 11 },
        { width: 16 },
        { width: 17 },
        { width: 11 },
        { width: 16 },
        { width: 17 },
        { width: 11 },
        { width: 16 },
        { width: 17 },
        { width: 11 },
        { width: 16 },
        { width: 17 },
        { width: 15 },
        { width: 20 }
      ];

      [5, 6, 8, 9, 11, 12, 14, 15, 17].forEach(col => {
        detail.getColumn(col).numFmt = '"Rp" #,##0';
      });

      detail.getColumn(16).numFmt = "#,##0";

      detail.autoFilter = {
        from: "A4",
        to: "Q4"
      };

      styleExcelBody(detail);

      // ===================================================
      // SHEET 2 — REKAPITULASI
      // ===================================================

      const recap = workbook.addWorksheet("02 Rekapitulasi");

      const recapHeaders = [
        "Tipe",
        "Jumlah Printer",
        "BK Qty",
        "Harga BK",
        "Subtotal BK",
        "C Qty",
        "Harga C",
        "Subtotal C",
        "M Qty",
        "Harga M",
        "Subtotal M",
        "Y Qty",
        "Harga Y",
        "Subtotal Y",
        "Total Botol",
        "Total Biaya"
      ];

      prepareExcelSheet(
        recap,
        "REKAPITULASI KEBUTUHAN TINTA",
        recapHeaders.length
      );

      recap.addRow([]);
      recap.addRow(recapHeaders);

      styleExcelHeader(recap.getRow(4));

      data.typeSummary.forEach(item => {
        recap.addRow([
          item.type,
          item.printers,

          item.quantities.BK,
          PRICES[item.type].BK,
          item.quantities.BK * PRICES[item.type].BK,

          item.quantities.C,
          PRICES[item.type].C,
          item.quantities.C * PRICES[item.type].C,

          item.quantities.M,
          PRICES[item.type].M,
          item.quantities.M * PRICES[item.type].M,

          item.quantities.Y,
          PRICES[item.type].Y,
          item.quantities.Y * PRICES[item.type].Y,

          COLORS.reduce(
            (sum, color) => sum + item.quantities[color],
            0
          ),

          item.total
        ]);
      });

      const recapTotals = [
        "TOTAL",
        data.countedPrinters,

        0, "", 0,
        0, "", 0,
        0, "", 0,
        0, "", 0,

        data.totalBottles,
        data.totalCost
      ];

      COLORS.forEach((color, index) => {
        const qtyColumn = [2, 5, 8, 11][index];
        const subColumn = [4, 7, 10, 13][index];

        recapTotals[qtyColumn + 1] = data.rows.reduce(
          (sum, row) => sum + row.quantities[color],
          0
        );

        recapTotals[subColumn + 1] = data.rows.reduce(
          (sum, row) =>
            sum + row.quantities[color] * PRICES[row.type][color],
          0
        );
      });

      addExcelTotal(recap, recapTotals);

      recap.columns = recapHeaders.map((header, index) => ({
        width: index === 0 ? 12 :
          index === 1 ? 16 : 16
      }));

      [4, 5, 7, 8, 10, 11, 13, 14, 16].forEach(col => {
        recap.getColumn(col).numFmt = '"Rp" #,##0';
      });

      [3, 6, 9, 12, 15].forEach(col => {
        recap.getColumn(col).numFmt = "#,##0";
      });

      recap.autoFilter = {
        from: "A4",
        to: "P4"
      };

      styleExcelBody(recap);

      // ===================================================
      // SHEET 3 — RENCANA PEMBELIAN
      // ===================================================

      const plan = workbook.addWorksheet("03 Rencana Pembelian");

      const planHeaders = [
        "Unit",
        "Tipe",

        "T1 BK",
        "T1 C",
        "T1 M",
        "T1 Y",
        "T1 Biaya",

        "T2 BK",
        "T2 C",
        "T2 M",
        "T2 Y",
        "T2 Biaya",

        "T3 BK",
        "T3 C",
        "T3 M",
        "T3 Y",
        "T3 Biaya",

        "Total Botol",
        "Total Biaya"
      ];

      prepareExcelSheet(
        plan,
        "RENCANA PEMBELIAN TIGA TAHAP",
        planHeaders.length
      );

      plan.addRow([]);
      plan.addRow(planHeaders);

      styleExcelHeader(plan.getRow(4));

      data.rows.forEach(row => {
        const stageCosts = row.stages.map(stage =>
          COLORS.reduce(
            (sum, color) =>
              sum + stage[color] * PRICES[row.type][color],
            0
          )
        );

        plan.addRow([
          row.unit,
          row.type,

          row.stages[0].BK,
          row.stages[0].C,
          row.stages[0].M,
          row.stages[0].Y,
          stageCosts[0],

          row.stages[1].BK,
          row.stages[1].C,
          row.stages[1].M,
          row.stages[1].Y,
          stageCosts[1],

          row.stages[2].BK,
          row.stages[2].C,
          row.stages[2].M,
          row.stages[2].Y,
          stageCosts[2],

          getRowBottleCount(row),
          getRowCost(row)
        ]);
      });
      
      const stageTotals = getStageTotals(data.rows);
      const planTotals = [
        "TOTAL",
        "",

        0, 0, 0, 0, stageTotals[0],

        0, 0, 0, 0, stageTotals[1],

        0, 0, 0, 0, stageTotals[2],

        data.totalBottles,
        data.totalCost
      ];

      data.rows.forEach(row => {
        COLORS.forEach((color, colorIndex) => {
          const columns = [
            [2, 7, 12],
            [3, 8, 13],
            [4, 9, 14],
            [5, 10, 15]
          ];

          columns[colorIndex].forEach((column, stageIndex) => {
            planTotals[column] += row.stages[stageIndex][color];
          });
        });
      });

      addExcelTotal(plan, planTotals);

      plan.columns = planHeaders.map((header, index) => ({
        width: index < 2 ? 22 : index % 5 === 1 ? 16 : 12
      }));

      [7, 12, 17, 19, 20].forEach(col => {
        plan.getColumn(col).numFmt = '"Rp" #,##0';
      });

      [3, 4, 5, 6, 8, 9, 10, 11, 13, 14, 15, 16, 18].forEach(col => {
        plan.getColumn(col).numFmt = "#,##0";
      });

      plan.autoFilter = {
        from: "A4",
        to: "T4"
      };

      styleExcelBody(plan);

      // ===================================================
      // SELESAI DAN UNDUH
      // ===================================================

      const buffer = await workbook.xlsx.writeBuffer();

      const blob = new Blob(
        [buffer],
        {
          type:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        }
      );

      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = url;

      link.download =
        "Pengajuan_Tinta_GoJak_TechOps_" +
        new Date().toISOString().slice(0, 10) +
        ".xlsx";

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);

      toast("File Excel berhasil dibuat.");

    } catch (error) {
      console.error("Export Excel gagal:", error);

      alert(
        "Gagal membuat Excel: " +
        (error.message || error)
      );

    } finally {
      const currentButton = $("#inkExportButton");

      if (currentButton) {
        currentButton.disabled = false;

        currentButton.innerHTML = `
          <i data-lucide="file-spreadsheet"></i>
          Unduh Excel (.xlsx)
        `;
      }

      refreshIcons();
    }
  }

  // =======================================================
  // EVENT HALAMAN DAN AUTH
  // =======================================================

  document.addEventListener("techops:pagechange", event => {
    if (event.detail?.page === "ink-request") {
      render();
    }
  });

  document.addEventListener("techops:authchange", () => {
    if (window.TechOps?.getActivePage() === "ink-request") {
      render();
    }
  });

  // =======================================================
  // PUBLIC MODULE
  // =======================================================

  window.InkRequestPage = {
    render,
    refresh
  };

})();
