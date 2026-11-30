
(function () {
  "use strict";

  const ui = () => window.TechOpsUI;
  const state = () => window.TechOpsState;

  const PRICES = {
    "001": { BK: 225000, C: 110000, M: 110000, Y: 110000 },
    "003": { BK: 110000, C: 110000, M: 110000, Y: 110000 },
    "664": { BK: 100000, C: 100000, M: 100000, Y: 100000 }
  };

  const COLORS = ["BK", "C", "M", "Y"];
  const STAGE_NAMES = ["Tahap 1", "Tahap 2", "Tahap 3"];

  let busy = false;
  let currentData = null;

  function esc(value) {
    return ui().escapeHTML(value == null ? "" : String(value));
  }

  function money(value) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(Number(value) || 0);
  }

  function number(value) {
    return new Intl.NumberFormat("id-ID").format(Number(value) || 0);
  }

  function normalizeType(value) {
    const matches = [...new Set(
      String(value || "").match(/001|003|664/g) || []
    )];

    return matches.length === 1 ? matches[0] : "";
  }

  function isActive(row) {
    return String(row.status || "").trim().toLowerCase() === "aktif";
  }

  function createKey(unit, type) {
    return unit + "||" + type;
  }

  function calculate(printers) {
    const groups = new Map();
    const unsupported = [];

    const activePrinters = printers.filter(isActive);

    activePrinters.forEach(printer => {
      const unit = String(printer.unit || "").trim();
      const type = normalizeType(printer.tinta);

      if (!unit || !type) {
        unsupported.push({
          unit: unit || "(Unit kosong)",
          serial: printer.serial || "-",
          tinta: printer.tinta || "(Tipe kosong)"
        });
        return;
      }

      const key = createKey(unit, type);

      if (!groups.has(key)) {
        groups.set(key, {
          key,
          unit,
          type,
          printers: 0,
          quantities: { BK: 0, C: 0, M: 0, Y: 0 },
          stages: [
            { BK: 0, C: 0, M: 0, Y: 0 },
            { BK: 0, C: 0, M: 0, Y: 0 },
            { BK: 0, C: 0, M: 0, Y: 0 }
          ]
        });
      }

      const group = groups.get(key);

      group.printers++;
      group.quantities.BK += 2;
      group.quantities.C++;
      group.quantities.M++;
      group.quantities.Y++;
    });

    const rows = [...groups.values()].sort((a, b) =>
      a.unit.localeCompare(b.unit, "id") ||
      a.type.localeCompare(b.type)
    );

    // Alokasikan botol utuh ke tiga tahap.
    // Setiap botol ditempatkan pada tahap dengan
    // nilai anggaran terkecil saat itu.
    const stageTotals = [0, 0, 0];

    rows.forEach(row => {
      COLORS.forEach(color => {
        const price = PRICES[row.type][color];

        for (let i = 0; i < row.quantities[color]; i++) {
          let stage = 0;

          for (let j = 1; j < 3; j++) {
            if (stageTotals[j] < stageTotals[stage]) {
              stage = j;
            }
          }

          row.stages[stage][color]++;
          stageTotals[stage] += price;
        }
      });
    });

    const typeSummary = {};

    rows.forEach(row => {
      if (!typeSummary[row.type]) {
        typeSummary[row.type] = {
          type: row.type,
          printers: 0,
          quantities: { BK: 0, C: 0, M: 0, Y: 0 },
          costs: { BK: 0, C: 0, M: 0, Y: 0 },
          total: 0
        };
      }

      const summary = typeSummary[row.type];

      summary.printers += row.printers;

      COLORS.forEach(color => {
        const qty = row.quantities[color];
        const cost = qty * PRICES[row.type][color];

        summary.quantities[color] += qty;
        summary.costs[color] += cost;
        summary.total += cost;
      });
    });

    const totalPrinters = rows.reduce(
      (sum, row) => sum + row.printers, 0
    );

    const totalBottles = rows.reduce(
      (sum, row) =>
        sum + COLORS.reduce(
          (n, color) => n + row.quantities[color], 0
        ), 0
    );

    const totalCost = Object.values(typeSummary).reduce(
      (sum, item) => sum + item.total, 0
    );

    return {
      rows,
      typeSummary: Object.values(typeSummary).sort(
        (a, b) => a.type.localeCompare(b.type)
      ),
      unsupported,
      activeCount: activePrinters.length,
      totalPrinters,
      totalBottles,
      totalCost,
      stageTotals
    };
  }

  async function loadData() {
    const result = await window.TechOpsAPI.get("printers.list", {
      includeArchived: true
    });

    const printers = Array.isArray(result) ? result : [];

    currentData = calculate(printers);

    return currentData;
  }

  function renderAccessDenied() {
    const host = ui().$("#appContent");

    host.innerHTML = `
      ${ui().pageHeading(
        "Pengajuan Tinta",
        "Perencanaan kebutuhan dan pembelian tinta printer.",
        "IT OPERATIONS"
      )}

      <section class="panel">
        <div class="empty-state">
          <i data-lucide="shield-lock"></i>
          <h3>Akses Admin diperlukan</h3>
          <p>Silakan login sebagai Admin untuk melihat dan membuat pengajuan tinta.</p>
          <button class="button button-primary"
            id="inkLoginButton" type="button">
            Login Admin
          </button>
        </div>
      </section>
    `;

    ui().$("#inkLoginButton").addEventListener("click", () => {
      ui().$("#techOpsAvatar")?.click();
    });

    ui().iconRefresh();
  }

  function render() {
    if (!state().authenticated) {
      renderAccessDenied();
      return;
    }

    const host = ui().$("#appContent");

    host.innerHTML = `
      ${ui().pageHeading(
        "Pengajuan Tinta",
        "Rekap kebutuhan tinta dan rencana pembelian printer aktif.",
        "IT OPERATIONS"
      )}

      <section class="dash-last-updated">
        <div>
          <strong>Data Pengajuan</strong>
          <small id="inkLastUpdated">Memuat data printer...</small>
        </div>
        <button class="dash-updated-icon"
          type="button" id="inkRefreshButton"
          aria-label="Perbarui data">
          <i data-lucide="refresh-cw"></i>
        </button>
      </section>

      <div id="inkResults">
        <div class="panel loading-panel">
          <span class="spinner"></span>
          Menghitung kebutuhan tinta...
        </div>
      </div>
    `;

    ui().$("#inkRefreshButton").addEventListener("click", refresh);

    ui().iconRefresh();

    refresh();
  }

  function renderResults(data) {
    const host = ui().$("#inkResults");
    if (!host) return;

    const rows = data.rows;
    const summary = data.typeSummary;

    const detailRows = rows.map(row => {
      const totalQty = COLORS.reduce(
        (sum, color) => sum + row.quantities[color], 0
      );

      const totalCost = COLORS.reduce(
        (sum, color) =>
          sum + row.quantities[color] * PRICES[row.type][color], 0
      );

      return `
        <tr>
          <td class="primary-cell">${esc(row.unit)}</td>
          <td><strong>${esc(row.type)}</strong></td>
          <td>${number(row.printers)}</td>
          ${COLORS.map(color => `
            <td>${number(row.quantities[color])}</td>
          `).join("")}
          <td>${number(totalQty)}</td>
          <td class="primary-cell">${money(totalCost)}</td>
        </tr>
      `;
    }).join("");

    const summaryRows = summary.map(item => `
      <tr>
        <td class="primary-cell">${esc(item.type)}</td>
        <td>${number(item.printers)}</td>
        ${COLORS.map(color => `
          <td>${number(item.quantities[color])}</td>
        `).join("")}
        <td>${number(
          COLORS.reduce((sum, color) => sum + item.quantities[color], 0)
        )}</td>
        <td class="primary-cell">${money(item.total)}</td>
      </tr>
    `).join("");

    const stageRows = rows.map(row => `
      <tr>
        <td class="primary-cell">${esc(row.unit)}</td>
        <td>${esc(row.type)}</td>
        ${row.stages.map((stage, index) => `
          <td>${number(stage.BK)}</td>
          <td>${number(stage.C)}</td>
          <td>${number(stage.M)}</td>
          <td>${number(stage.Y)}</td>
          <td>${money(
            COLORS.reduce(
              (sum, color) =>
                sum + stage[color] * PRICES[row.type][color], 0
            )
          )}</td>
        `).join("")}
      </tr>
    `).join("");

    const stageGrandTotals = [0, 0, 0];

    rows.forEach(row => {
      row.stages.forEach((stage, index) => {
        stageGrandTotals[index] += COLORS.reduce(
          (sum, color) =>
            sum + stage[color] * PRICES[row.type][color], 0
        );
      });
    });

    host.innerHTML = `
      <div class="stats-grid">
        <article class="stat-card">
          <div>
            <div class="stat-label">Printer Aktif</div>
            <div class="stat-value">${number(data.activeCount)}</div>
            <div class="stat-note">Dari data inventaris printer</div>
          </div>
          <span class="stat-icon teal">
            <i data-lucide="printer"></i>
          </span>
        </article>

        <article class="stat-card">
          <div>
            <div class="stat-label">Total Botol</div>
            <div class="stat-value">${number(data.totalBottles)}</div>
            <div class="stat-note">BK, C, M, dan Y</div>
          </div>
          <span class="stat-icon blue">
            <i data-lucide="package"></i>
          </span>
        </article>

        <article class="stat-card">
          <div>
            <div class="stat-label">Total Anggaran</div>
            <div class="stat-value">${money(data.totalCost)}</div>
            <div class="stat-note">Sesuai daftar harga</div>
          </div>
          <span class="stat-icon green">
            <i data-lucide="wallet"></i>
          </span>
        </article>

        <article class="stat-card">
          <div>
            <div class="stat-label">Printer Tidak Terhitung</div>
            <div class="stat-value">${number(data.unsupported.length)}</div>
            <div class="stat-note">Unit atau tipe tinta perlu diperiksa</div>
          </div>
          <span class="stat-icon amber">
            <i data-lucide="alert-circle"></i>
          </span>
        </article>
      </div>

      <section class="panel">
        <div class="panel-header">
          <div>
            <h2>A. Rincian Pengajuan per Unit</h2>
            <p class="panel-subtitle">
              Satu baris untuk setiap kombinasi unit dan tipe tinta.
            </p>
          </div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>UNIT</th>
                <th>TIPE</th>
                <th>PRINTER</th>
                <th>BK</th>
                <th>C</th>
                <th>M</th>
                <th>Y</th>
                <th>TOTAL BOTOL</th>
                <th>TOTAL BIAYA</th>
              </tr>
            </thead>
            <tbody>
              ${detailRows || `
                <tr><td colspan="9">Tidak ada data printer aktif.</td></tr>
              `}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <div class="panel-header">
          <div>
            <h2>B. Rekapitulasi Berdasarkan Tipe Tinta</h2>
            <p class="panel-subtitle">
              Harga per botol:
              001 BK Rp225.000, 001/003 lainnya Rp110.000,
              dan 664 Rp100.000.
            </p>
          </div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>TIPE</th>
                <th>PRINTER</th>
                <th>BK</th>
                <th>C</th>
                <th>M</th>
                <th>Y</th>
                <th>TOTAL BOTOL</th>
                <th>TOTAL BIAYA</th>
              </tr>
            </thead>
            <tbody>
              ${summaryRows || ""}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <div class="panel-header">
          <div>
            <h2>C. Rencana Pembelian Tiga Tahap</h2>
            <p class="panel-subtitle">
              Botol utuh dibagi dengan mempertimbangkan pemerataan nilai anggaran.
            </p>
          </div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th rowspan="2">UNIT</th>
                <th rowspan="2">TIPE</th>
                ${STAGE_NAMES.map(name => `
                  <th colspan="5">${name.toUpperCase()}</th>
                `).join("")}
              </tr>
              <tr>
                ${STAGE_NAMES.map(() => `
                  <th>BK</th><th>C</th><th>M</th><th>Y</th><th>BIAYA</th>
                `).join("")}
              </tr>
            </thead>
            <tbody>${stageRows}</tbody>
          </table>
        </div>

        <div class="stats-grid">
          ${stageGrandTotals.map((total, index) => `
            <article class="stat-card">
              <div>
                <div class="stat-label">${STAGE_NAMES[index]}</div>
                <div class="stat-value">${money(total)}</div>
                <div class="stat-note">Nilai pembelian</div>
              </div>
              <span class="stat-icon blue">
                <i data-lucide="shopping-cart"></i>
              </span>
            </article>
          `).join("")}
        </div>

        <div class="notice">
          Pembagian dilakukan menggunakan jumlah botol utuh.
          Nilai antar tahap dibuat sedekat mungkin, bukan memaksakan
          pembagian pecahan botol.
        </div>
      </section>

      ${data.unsupported.length ? `
        <section class="panel">
          <div class="panel-header">
            <h2>Data Printer yang Perlu Diperiksa</h2>
          </div>
          <div class="notice warning">
            Ada ${data.unsupported.length} printer aktif yang belum dihitung
            karena unit atau tipe tinta kosong/tidak dikenali.
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>UNIT</th><th>SERIAL</th><th>TIPE TINTA</th></tr>
              </thead>
              <tbody>
                ${data.unsupported.map(item => `
                  <tr>
                    <td>${esc(item.unit)}</td>
                    <td>${esc(item.serial)}</td>
                    <td>${esc(item.tinta)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </section>
      ` : ""}

      <section class="panel">
        <div class="panel-header">
          <div>
            <h2>Unduh Hasil Pengajuan</h2>
            <p class="panel-subtitle">
              File Excel berisi tiga sheet rincian, rekapitulasi,
              dan rencana pembelian.
            </p>
          </div>
        </div>

        <button class="button button-primary"
          type="button" id="inkExportButton">
          <i data-lucide="file-spreadsheet"></i>
          Unduh Excel (.xlsx)
        </button>
      </section>
    `;

    ui().$("#inkExportButton").addEventListener("click", exportExcel);

    ui().iconRefresh();
  }

  async function refresh() {
    if (!state().authenticated) {
      renderAccessDenied();
      return;
    }

    const button = ui().$("#inkRefreshButton");

    if (busy) return;
    busy = true;

    if (button) button.disabled = true;

    try {
      const data = await loadData();

      const updated = ui().$("#inkLastUpdated");

      if (updated) {
        updated.textContent = new Intl.DateTimeFormat("id-ID", {
          dateStyle: "medium",
          timeStyle: "short"
        }).format(new Date());
      }

      renderResults(data);

    } catch (error) {
      const host = ui().$("#inkResults");

      if (host) {
        host.innerHTML = `
          <section class="panel error-state">
            <h3>Gagal mengambil data printer</h3>
            <p>${esc(error.message || error)}</p>
            <button class="button button-primary"
              id="inkRetryButton" type="button">
              Coba lagi
            </button>
          </section>
        `;

        ui().$("#inkRetryButton").addEventListener("click", refresh);
      }

    } finally {
      busy = false;

      const currentButton = ui().$("#inkRefreshButton");
      if (currentButton) currentButton.disabled = false;
    }
  }

  function styleHeader(row) {
    row.height = 24;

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
        vertical: "middle",
        horizontal: "center"
      };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFCBD5E1" } }
      };
    });
  }

  function styleBody(sheet) {
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber <= 2) return;

      row.eachCell(cell => {
        cell.alignment = {
          vertical: "middle",
          horizontal: typeof cell.value === "number" ? "right" : "left"
        };

        cell.border = {
          bottom: { style: "hair", color: { argb: "FFE2E8F0" } }
        };

        if (cell.value && typeof cell.value === "object" && cell.value.formula) {
          cell.numFmt = '"Rp" #,##0';
        }
      });
    });
  }

  async function exportExcel() {
    if (!currentData || busy) return;

    if (!window.ExcelJS) {
      alert("Komponen Excel belum berhasil dimuat. Periksa koneksi internet lalu muat ulang halaman.");
      return;
    }

    const button = ui().$("#inkExportButton");
    if (button) {
      button.disabled = true;
      button.textContent = "Menyiapkan Excel...";
    }

    try {
      const data = currentData;
      const workbook = new ExcelJS.Workbook();

      workbook.creator = "GoJak TechOps";
      workbook.subject = "Rekapitulasi Pengajuan Tinta Printer";
      workbook.title = "Pengajuan Tinta GoJak TechOps";
      workbook.created = new Date();
      workbook.calcProperties.fullCalcOnLoad = true;

      // SHEET 1: RINCIAN PENGAJUAN
      const detail = workbook.addWorksheet("01 Rincian");
      detail.mergeCells("A1:P1");
      detail.getCell("A1").value = "GOJAK TECHOPS - RINCIAN PENGAJUAN TINTA";
      detail.getCell("A1").font = { bold: true, size: 15 };
      detail.getCell("A1").alignment = { horizontal: "center" };

      detail.mergeCells("A2:P2");
      detail.getCell("A2").value = "Data printer aktif · " +
        new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(new Date());

      detail.addRow([]);
      detail.addRow([
        "Unit", "Tipe", "Jumlah Printer",
        "BK Qty", "Harga BK", "Subtotal BK",
        "C Qty", "Harga C", "Subtotal C",
        "M Qty", "Harga M", "Subtotal M",
        "Y Qty", "Harga Y", "Subtotal Y",
        "Total Botol", "Total Biaya"
      ]);

      // Sesuaikan jumlah kolom judul.
      detail.unMergeCells("A1:P1");
      detail.mergeCells("A1:Q1");
      detail.unMergeCells("A2:P2");
      detail.mergeCells("A2:Q2");

      styleHeader(detail.getRow(4));

      data.rows.forEach(row => {
        const excelRow = detail.addRow([
          row.unit,
          row.type,
          row.printers,
          row.quantities.BK,
          PRICES[row.type].BK,
          { formula: `D${detail.rowCount + 1}*E${detail.rowCount + 1}` },
          row.quantities.C,
          PRICES[row.type].C,
          { formula: `G${detail.rowCount + 1}*H${detail.rowCount + 1}` },
          row.quantities.M,
          PRICES[row.type].M,
          { formula: `J${detail.rowCount + 1}*K${detail.rowCount + 1}` },
          row.quantities.Y,
          PRICES[row.type].Y,
          { formula: `M${detail.rowCount + 1}*N${detail.rowCount + 1}` },
          { formula: `D${detail.rowCount + 1}+G${detail.rowCount + 1}+J${detail.rowCount + 1}+M${detail.rowCount + 1}` },
          { formula: `F${detail.rowCount + 1}+I${detail.rowCount + 1}+L${detail.rowCount + 1}+O${detail.rowCount + 1}` }
        ]);

        excelRow.getCell(2).numFmt = "@";
      });

      const detailTotalRow = detail.addRow([
        "TOTAL", "", "",
        { formula: `SUM(D5:D${detail.rowCount})` }, "",
        { formula: `SUM(F5:F${detail.rowCount})` },
        { formula: `SUM(G5:G${detail.rowCount})` }, "",
        { formula: `SUM(I5:I${detail.rowCount})` },
        { formula: `SUM(J5:J${detail.rowCount})` }, "",
        { formula: `SUM(L5:L${detail.rowCount})` },
        { formula: `SUM(M5:M${detail.rowCount})` }, "",
        { formula: `SUM(O5:O${detail.rowCount})` },
        { formula: `SUM(P5:P${detail.rowCount})` },
        { formula: `SUM(Q5:Q${detail.rowCount})` }
      ]);

      detailTotalRow.font = { bold: true };
      detail.columns = [
        { width: 22 }, { width: 10 }, { width: 15 },
        { width: 10 }, { width: 15 }, { width: 16 },
        { width: 10 }, { width: 15 }, { width: 16 },
        { width: 10 }, { width: 15 }, { width: 16 },
        { width: 10 }, { width: 15 }, { width: 16 },
        { width: 14 }, { width: 19 }
      ];

      detail.views = [{ state: "frozen", ySplit: 4 }];
      detail.autoFilter = { from: "A4", to: "Q4" };

      // SHEET 2: REKAPITULASI
      const recap = workbook.addWorksheet("02 Rekapitulasi");

      recap.addRow(["GOJAK TECHOPS - REKAPITULASI TINTA"]);
      recap.mergeCells("A1:G1");
      recap.getCell("A1").font = { bold: true, size: 15 };

      recap.addRow(["Tipe", "Printer", "BK", "C", "M", "Y", "Total Botol", "Total Biaya"]);
      styleHeader(recap.getRow(2));

      data.typeSummary.forEach(item => {
        recap.addRow([
          item.type,
          item.printers,
          item.quantities.BK,
          item.quantities.C,
          item.quantities.M,
          item.quantities.Y,
          { formula: `C${recap.rowCount + 1}+D${recap.rowCount + 1}+E${recap.rowCount + 1}+F${recap.rowCount + 1}` },
          item.total
        ]);
      });

      recap.addRow([
        "TOTAL",
        { formula: `SUM(B3:B${recap.rowCount})` },
        { formula: `SUM(C3:C${recap.rowCount})` },
        { formula: `SUM(D3:D${recap.rowCount})` },
        { formula: `SUM(E3:E${recap.rowCount})` },
        { formula: `SUM(F3:F${recap.rowCount})` },
        { formula: `SUM(G3:G${recap.rowCount})` },
        { formula: `SUM(H3:H${recap.rowCount})` }
      ]);

      recap.columns = [
        { width: 12 }, { width: 13 }, { width: 12 },
        { width: 12 }, { width: 12 }, { width: 12 },
        { width: 17 }, { width: 22 }
      ];

      // SHEET 3: RENCANA PEMBELIAN
      const plan = workbook.addWorksheet("03 Rencana Pembelian");

      plan.mergeCells("A1:Q1");
      plan.getCell("A1").value = "GOJAK TECHOPS - RENCANA PEMBELIAN TIGA TAHAP";
      plan.getCell("A1").font = { bold: true, size: 15 };

      plan.addRow([
        "Unit", "Tipe",
        "T1 BK", "T1 C", "T1 M", "T1 Y", "T1 Biaya",
        "T2 BK", "T2 C", "T2 M", "T2 Y", "T2 Biaya",
        "T3 BK", "T3 C", "T3 M", "T3 Y", "T3 Biaya"
      ]);

      styleHeader(plan.getRow(2));

      data.rows.forEach(row => {
        const r = plan.addRow([
          row.unit, row.type,
          row.stages[0].BK, row.stages[0].C,
          row.stages[0].M, row.stages[0].Y,
          null,
          row.stages[1].BK, row.stages[1].C,
          row.stages[1].M, row.stages[1].Y,
          null,
          row.stages[2].BK, row.stages[2].C,
          row.stages[2].M, row.stages[2].Y,
          null
        ]);

        const n = r.number;

        [7, 12, 17].forEach((column, index) => {
          const start = index * 5 + 3;
          const bk = String.fromCharCode(64 + start);
          const c = String.fromCharCode(65 + start);
          const m = String.fromCharCode(66 + start);
          const y = String.fromCharCode(67 + start);

          r.getCell(column).value = {
            formula:
              `${bk}${n}*${PRICES[row.type].BK}` +
              `+${c}${n}*${PRICES[row.type].C}` +
              `+${m}${n}*${PRICES[row.type].M}` +
              `+${y}${n}*${PRICES[row.type].Y}`
          };
        });
      });

      plan.columns = [
        { width: 22 }, { width: 10 },
        ...Array.from({ length: 15 }, () => ({ width: 12 }))
      ];

      const planTotal = plan.addRow([
        "TOTAL", "",
        { formula: `SUM(C3:C${plan.rowCount})` },
        { formula: `SUM(D3:D${plan.rowCount})` },
        { formula: `SUM(E3:E${plan.rowCount})` },
        { formula: `SUM(F3:F${plan.rowCount})` },
        { formula: `SUM(G3:G${plan.rowCount})` },
        { formula: `SUM(H3:H${plan.rowCount})` },
        { formula: `SUM(I3:I${plan.rowCount})` },
        { formula: `SUM(J3:J${plan.rowCount})` },
        { formula: `SUM(K3:K${plan.rowCount})` },
        { formula: `SUM(L3:L${plan.rowCount})` },
        { formula: `SUM(M3:M${plan.rowCount})` },
        { formula: `SUM(N3:N${plan.rowCount})` },
        { formula: `SUM(O3:O${plan.rowCount})` },
        { formula: `SUM(P3:P${plan.rowCount})` },
        { formula: `SUM(Q3:Q${plan.rowCount})` }
      ]);

      planTotal.font = { bold: true };

      [detail, recap, plan].forEach(sheet => {
        styleBody(sheet);
        sheet.eachRow(row => {
          row.eachCell(cell => {
            if (cell.value && typeof cell.value === "object" && cell.value.formula) {
              cell.numFmt = '"Rp" #,##0';
            }
          });
        });
      });

      const buffer = await workbook.xlsx.writeBuffer();

      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "Pengajuan_Tinta_GoJak_TechOps_" +
        new Date().toISOString().slice(0, 10) + ".xlsx";

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);

      ui().toast("File Excel berhasil dibuat.");

    } catch (error) {
      console.error("Gagal membuat Excel:", error);
      alert("Gagal membuat Excel: " + (error.message || error));

    } finally {
      const currentButton = ui().$("#inkExportButton");

      if (currentButton) {
        currentButton.disabled = false;
        currentButton.innerHTML =
          '<i data-lucide="file-spreadsheet"></i> Unduh Excel (.xlsx)';
      }

      ui().iconRefresh();
    }
  }

  window.InkRequestPage = {
    render,
    refresh
  };

})();
