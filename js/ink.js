/* =========================================================
   GOJAK TECHOPS — PENGAJUAN TINTA
   File: js/ink.js

   - Mesin perhitungan kebutuhan tinta
   - Data dari API printers.list
   - Printer Arsip tidak dihitung
   - Pembagian pembelian menjadi 4 tahap
   - Ekspor PDF A4 Portrait
   - Ekspor Excel 3 sheet
   - Dipanggil oleh tombol ekspor di halaman Inventory
   ========================================================= */

(function () {
  "use strict";

  const COLORS = ["BK", "C", "M", "Y"];
  const STAGE_NAMES = ["Tahap 1", "Tahap 2", "Tahap 3", "Tahap 4"];

  const PRICES = {
    "001": { BK: 225000, C: 110000, M: 110000, Y: 110000 },
    "003": { BK: 110000, C: 110000, M: 110000, Y: 110000 },
    "664": { BK: 100000, C: 100000, M: 100000, Y: 100000 }
  };

  const state = { loading: false };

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
    return new Intl.NumberFormat("id-ID").format(Number(value) || 0);
  }

  function formatMoney(value) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(Number(value) || 0);
  }

  function isAdmin() {
    return window.TechOpsAPI?.isAuthenticated() === true;
  }

  function normalizeType(value) {
    const matches = [
      ...new Set(String(value || "").match(/\b001\b|\b003\b|\b664\b/g) || [])
    ];
    return matches.length === 1 ? matches[0] : "";
  }

  function isArchived(printer) {
    return String(printer.status || "").trim().toLowerCase() === "arsip";
  }

  function getUnit(printer) {
    return String(printer.unit || "").trim();
  }

  function calculate(printers) {
    const groups = new Map();
    const unsupported = [];
    const activePrinters = printers.filter(printer => !isArchived(printer));

    activePrinters.forEach(printer => {
      const unit = getUnit(printer);
      const type = normalizeType(printer.tinta);

      if (!unit || !type) {
        unsupported.push({
          unit: unit || "(Unit kosong)",
          serial: printer.serial || "-",
          tinta: printer.tinta || "(Tipe tinta tidak dikenali)",
          reason: !unit && !type
            ? "Unit dan tipe tinta belum valid"
            : !unit
              ? "Nama unit kosong"
              : "Tipe tinta tidak dikenali"
        });
        return;
      }

      const key = `${unit}||${type}`;
      if (!groups.has(key)) {
        groups.set(key, {
          unit,
          type,
          printers: 0,
          quantities: { BK: 0, C: 0, M: 0, Y: 0 },
          stages: Array.from(
            { length: STAGE_NAMES.length },
            () => ({ BK: 0, C: 0, M: 0, Y: 0 })
          )
        });
      }

      const row = groups.get(key);
      row.printers += 1;
      row.quantities.BK += 2;
      row.quantities.C += 1;
      row.quantities.M += 1;
      row.quantities.Y += 1;
    });

    const rows = [...groups.values()].sort((a, b) =>
      a.unit.localeCompare(b.unit, "id") || a.type.localeCompare(b.type)
    );

    // Setiap tipe dan warna dibagi merata ke empat tahap.
    // Jika jumlah sama, pilih tahap dengan nilai anggaran terkecil.
    const stageTotals = Array(STAGE_NAMES.length).fill(0);
    const typeColorStageCounts = new Map();

    COLORS.forEach(color => {
      rows.forEach(row => {
        const price = PRICES[row.type][color];
        const key = `${row.type}||${color}`;

        if (!typeColorStageCounts.has(key)) {
          typeColorStageCounts.set(key, Array(STAGE_NAMES.length).fill(0));
        }

        const counts = typeColorStageCounts.get(key);
        for (let i = 0; i < row.quantities[color]; i++) {
          let selectedStage = 0;

          for (let j = 1; j < STAGE_NAMES.length; j++) {
            if (
              counts[j] < counts[selectedStage] ||
              (
                counts[j] === counts[selectedStage] &&
                stageTotals[j] < stageTotals[selectedStage]
              )
            ) {
              selectedStage = j;
            }
          }

          row.stages[selectedStage][color] += 1;
          counts[selectedStage] += 1;
          stageTotals[selectedStage] += price;
        }
      });
    });

    const summaryMap = new Map();
    rows.forEach(row => {
      if (!summaryMap.has(row.type)) {
        summaryMap.set(row.type, {
          type: row.type,
          printers: 0,
          quantities: { BK: 0, C: 0, M: 0, Y: 0 },
          total: 0
        });
      }

      const summary = summaryMap.get(row.type);
      summary.printers += row.printers;

      COLORS.forEach(color => {
        const qty = row.quantities[color];
        summary.quantities[color] += qty;
        summary.total += qty * PRICES[row.type][color];
      });
    });

    const typeSummary = [...summaryMap.values()].sort(
      (a, b) => a.type.localeCompare(b.type)
    );

    const totalBottles = rows.reduce(
      (total, row) => total + COLORS.reduce(
        (sum, color) => sum + row.quantities[color], 0
      ), 0
    );

    const totalCost = typeSummary.reduce((sum, item) => sum + item.total, 0);

    return {
      rows,
      typeSummary,
      unsupported,
      activeCount: activePrinters.length,
      countedPrinters: rows.reduce((sum, row) => sum + row.printers, 0),
      totalBottles,
      totalCost
    };
  }

  async function loadData(onProgress) {
    onProgress?.("Mengambil data printer terbaru...");

    const printers = await window.TechOpsAPI.get(
      "printers.list",
      { includeArchived: true }
    );

    onProgress?.("Memvalidasi data printer...");

    if (!Array.isArray(printers)) {
      throw new Error("Data printer tidak berbentuk daftar.");
    }

    onProgress?.("Menghitung kebutuhan dan pembagian tinta...");

    return calculate(printers);
  }

  function getStageTotals(rows) {
    const totals = Array(STAGE_NAMES.length).fill(0);
    rows.forEach(row => {
            row.stages.forEach((stage, index) => {
        totals[index] += COLORS.reduce(
          (sum, color) => sum + stage[color] * PRICES[row.type][color], 0
        );
      });
    });
    return totals;
  }

  function getRowCost(row) {
    return COLORS.reduce(
      (sum, color) => sum + row.quantities[color] * PRICES[row.type][color], 0
    );
  }

  function getRowBottleCount(row) {
    return COLORS.reduce((sum, color) => sum + row.quantities[color], 0);
  }

  function getStageTypeSummary(rows, stageIndex) {
    const summary = new Map();

    rows.forEach(row => {
      if (!summary.has(row.type)) {
        summary.set(row.type, {
          type: row.type,
          quantities: { BK: 0, C: 0, M: 0, Y: 0 },
          total: 0
        });
      }

      const item = summary.get(row.type);
      const stage = row.stages[stageIndex];

      COLORS.forEach(color => {
        item.quantities[color] += stage[color];
        item.total += stage[color] * PRICES[row.type][color];
      });
    });

    return [...summary.values()].sort((a, b) => a.type.localeCompare(b.type));
  }

  function buildPrintDocument(data) {
    const totalByColor = color => data.rows.reduce(
      (sum, row) => sum + row.quantities[color], 0
    );
    const stageTotals = getStageTotals(data.rows);

    const detailRows = data.rows.map(row => `
      <tr>
        <td class="text-left">${escapeHTML(row.unit)}</td>
        <td>${escapeHTML(row.type)}</td>
        <td>${formatNumber(row.printers)}</td>
        ${COLORS.map(color => `<td>${formatNumber(row.quantities[color])}</td>`).join("")}
        <td>${formatNumber(getRowBottleCount(row))}</td>
        <td class="text-right">${formatMoney(getRowCost(row))}</td>
      </tr>
    `).join("");

    const recapRows = data.typeSummary.map(item => `
      <tr>
        <td>${escapeHTML(item.type)}</td>
        <td>${formatNumber(item.printers)}</td>
        ${COLORS.map(color => `<td>${formatNumber(item.quantities[color])}</td>`).join("")}
        <td>${formatNumber(COLORS.reduce((sum, color) => sum + item.quantities[color], 0))}</td>
        <td class="text-right">${formatMoney(item.total)}</td>
      </tr>
    `).join("");

    const stageRows = STAGE_NAMES.map((name, index) => `
      <tr>
        <td>${name}</td>
        <td class="text-right">${formatMoney(stageTotals[index])}</td>
        <td>${data.totalCost
          ? (stageTotals[index] / data.totalCost * 100).toFixed(2).replace(".", ",") + "%"
          : "0%"}</td>
      </tr>
    `).join("");

    const stageSections = STAGE_NAMES.map((name, index) => {
      const summary = getStageTypeSummary(data.rows, index);
      const totals = { BK: 0, C: 0, M: 0, Y: 0 };

      const rows = summary.map(item => {
        COLORS.forEach(color => { totals[color] += item.quantities[color]; });
        const bottles = COLORS.reduce((sum, color) => sum + item.quantities[color], 0);
        return `
          <tr>
            <td>${escapeHTML(item.type)}</td>
            ${COLORS.map(color => `<td>${formatNumber(item.quantities[color])}</td>`).join("")}
            <td>${formatNumber(bottles)}</td>
            <td class="text-right">${formatMoney(item.total)}</td>
          </tr>
        `;
      }).join("");

      const bottles = COLORS.reduce((sum, color) => sum + totals[color], 0);
      const cost = summary.reduce((sum, item) => sum + item.total, 0);

      return `
        <section class="print-stage">
          <h3>${name} — ${formatMoney(stageTotals[index])}</h3>
          <table>
            <thead><tr><th>Tipe</th><th>BK</th><th>C</th><th>M</th><th>Y</th><th>Total Tinta</th><th>Biaya</th></tr></thead>
            <tbody>
              ${rows || '<tr><td colspan="7">Belum ada data.</td></tr>'}
              <tr class="total">
                <td>TOTAL</td>
                ${COLORS.map(color => `<td>${formatNumber(totals[color])}</td>`).join("")}
                <td>${formatNumber(bottles)}</td>
                <td class="text-right">${formatMoney(cost)}</td>
              </tr>
            </tbody>
          </table>
        </section>
      `;
    }).join("");

    const unsupportedRows = data.unsupported.map(item => `
      <tr>
        <td>${escapeHTML(item.unit)}</td>
        <td>${escapeHTML(item.serial)}</td>
        <td>${escapeHTML(item.tinta)}</td>
        <td>${escapeHTML(item.reason)}</td>
      </tr>
    `).join("");

    const generatedAt = new Intl.DateTimeFormat("id-ID", {
      dateStyle: "long",
      timeStyle: "short"
    }).format(new Date());

    // Gunakan stylesheet aplikasi yang sudah tersedia.
    //const printCss = new URL("css/components.css", window.location.href).href;

    return `
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Pengajuan Tinta GoJak TechOps</title>
      </head>
      <body class="ink-print-document">
        <header class="print-header">
          <h1>Pengajuan Kebutuhan Tinta Printer</h1>
          <p>Data dibuat: ${escapeHTML(generatedAt)}</p>
        </header>

        <div class="print-summary">
          <div><span>Printer Aktif</span><strong>${formatNumber(data.activeCount)}</strong></div>
          <div><span>Printer Terhitung</span><strong>${formatNumber(data.countedPrinters)}</strong></div>
          <div><span>Total Tinta</span><strong>${formatNumber(data.totalBottles)}</strong></div>
          <div><span>Total Anggaran</span><strong>${formatMoney(data.totalCost)}</strong></div>
        </div>

        <section class="print-section">
          <h2>A. Rincian Pengajuan per Unit</h2>
          <table>
            <thead><tr><th>Unit</th><th>Tipe</th><th>Printer</th><th>BK</th><th>C</th><th>M</th><th>Y</th><th>Total Tinta</th><th>Total Biaya</th></tr></thead>
            <tbody>
              ${detailRows || '<tr><td colspan="9">Belum ada data.</td></tr>'}
              <tr class="total">
                <td colspan="2">TOTAL</td>
                <td>${formatNumber(data.countedPrinters)}</td>
                ${COLORS.map(color => `<td>${formatNumber(totalByColor(color))}</td>`).join("")}
                <td>${formatNumber(data.totalBottles)}</td>
                <td class="text-right">${formatMoney(data.totalCost)}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section class="print-section">
          <h2>B. Rekapitulasi Berdasarkan Tipe Tinta</h2>
          <table>
            <thead><tr><th>Tipe</th><th>Printer</th><th>BK</th><th>C</th><th>M</th><th>Y</th><th>Total Tinta</th><th>Total Biaya</th></tr></thead>
            <tbody>
              ${recapRows || '<tr><td colspan="8">Belum ada data.</td></tr>'}
              <tr class="total">
                <td>TOTAL</td><td>${formatNumber(data.countedPrinters)}</td>
                ${COLORS.map(color => `<td>${formatNumber(totalByColor(color))}</td>`).join("")}
                <td>${formatNumber(data.totalBottles)}</td>
                <td class="text-right">${formatMoney(data.totalCost)}</td>
              </tr>
            </tbody>
          </table>

          <h2 class="print-subheading">Ringkasan Anggaran Empat Tahap</h2>
          <table>
            <thead><tr><th>Tahap</th><th>Total Biaya</th><th>Persentase</th></tr></thead>
            <tbody>${stageRows}</tbody>
          </table>
        </section>

        <section class="print-section print-page-break">
          <h2>C. Rencana Pembelian Empat Tahap</h2>
          ${stageSections}
        </section>

        ${data.unsupported.length ? `
          <section class="print-section print-page-break">
            <h2>D. Data Printer Tidak Terhitung</h2>
            <p>${formatNumber(data.unsupported.length)} printer perlu diperiksa dan belum masuk perhitungan.</p>
            <table>
              <thead><tr><th>Unit</th><th>Serial</th><th>Tipe Tinta</th><th>Keterangan</th></tr></thead>
              <tbody>${unsupportedRows}</tbody>
            </table>
          </section>
        ` : ""}
      </body>
      </html>
    `;
  }

   //pdf
  
async function exportPDF(data, onProgress) {
  if (!data) {
    throw new Error("Data kebutuhan tinta belum tersedia.");
  }

  if (typeof window.html2pdf !== "function") {
    throw new Error(
      "Library PDF belum tersedia. Periksa koneksi internet dan muat ulang aplikasi."
    );
  }

  const documentHTML = buildPrintDocument(data);
  const iframe = document.createElement("iframe");

  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.left = "-10000px";
  iframe.style.top = "0";
  iframe.style.width = "850px";
  iframe.style.height = "1200px";
  iframe.style.border = "0";

  const loadPromise = new Promise((resolve, reject) => {
    iframe.addEventListener("load", resolve, { once: true });
    iframe.addEventListener(
      "error",
      () => reject(new Error("Dokumen PDF gagal disiapkan.")),
      { once: true }
    );
  });

  try {
    document.body.appendChild(iframe);
    iframe.srcdoc = documentHTML;

    await loadPromise;

    const printBody = iframe.contentDocument?.body;

    if (!printBody) {
      throw new Error("Isi dokumen PDF tidak ditemukan.");
    }

    const now = new Date();
    const datePart = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")
    ].join("-");

    const filename = `Pengajuan_Tinta_${datePart}.pdf`;

    const printCSS = `
      html,
      body.ink-print-document {
        width: 100%;
        min-height: 100%;
        margin: 0;
        padding: 0;
        background: #ffffff !important;
        color: #172033 !important;
        font-family: Arial, Helvetica, sans-serif !important;
        font-size: 11px !important;
        line-height: 1.45 !important;
        color-scheme: light !important;
      }

      .ink-print-document,
      .ink-print-document * {
        box-sizing: border-box !important;
        background-image: none !important;
        box-shadow: none !important;
        text-shadow: none !important;
      }

      .ink-print-document {
        padding: 12px !important;
      }

      .ink-print-document h1 {
        margin: 0 0 6px !important;
        color: #172033 !important;
        font-size: 22px !important;
        font-weight: 700 !important;
      }

      .ink-print-document h2 {
        margin: 20px 0 10px !important;
        color: #172033 !important;
        font-size: 15px !important;
        font-weight: 700 !important;
      }

      .ink-print-document h3 {
        margin: 14px 0 8px !important;
        color: #172033 !important;
        font-size: 13px !important;
        font-weight: 700 !important;
      }

      .ink-print-document p {
        margin: 4px 0 10px !important;
        color: #475569 !important;
      }

      .ink-print-document .print-summary {
        display: grid !important;
        grid-template-columns: repeat(4, 1fr) !important;
        gap: 8px !important;
        margin: 16px 0 !important;
      }

      .ink-print-document .print-summary > div {
        padding: 10px !important;
        border: 1px solid #d8dee8 !important;
        border-radius: 5px !important;
        background: #f5f7fa !important;
      }

      .ink-print-document .print-summary span {
        display: block !important;
        margin-bottom: 4px !important;
        color: #475569 !important;
      }

      .ink-print-document .print-summary strong {
        display: block !important;
        color: #172033 !important;
        font-size: 15px !important;
      }

      .ink-print-document table {
        width: 100% !important;
        margin: 8px 0 16px !important;
        border-collapse: collapse !important;
        border-spacing: 0 !important;
        background: #ffffff !important;
        color: #172033 !important;
        font-size: 9px !important;
      }

      .ink-print-document th,
      .ink-print-document td {
        padding: 6px 5px !important;
        border: 1px solid #cbd5e1 !important;
        background: #ffffff !important;
        color: #172033 !important;
        text-align: center !important;
        vertical-align: middle !important;
      }

      .ink-print-document th {
        background: #e8eef6 !important;
        color: #172033 !important;
        font-weight: 700 !important;
      }

      .ink-print-document td.text-left {
        text-align: left !important;
      }

      .ink-print-document td.text-right {
        text-align: right !important;
      }

      .ink-print-document tr.total td {
        background: #eef2f7 !important;
        color: #172033 !important;
        font-weight: 700 !important;
      }

      .ink-print-document .print-section,
      .ink-print-document .print-stage {
        margin-bottom: 18px !important;
        background: #ffffff !important;
        color: #172033 !important;
      }

      .ink-print-document .print-page-break {
        break-before: page !important;
        page-break-before: always !important;
      }

      .ink-print-document .print-subheading {
        margin-top: 18px !important;
      }

      @media print {
        html,
        body.ink-print-document {
          background: #ffffff !important;
          color: #172033 !important;
        }
      }
    `;

    const pdfWorker = window.html2pdf()
      .set({
        margin: [10, 10, 10, 10],
        filename,
        image: {
          type: "jpeg",
          quality: 0.98
        },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: "#ffffff",
          logging: false,
          windowWidth: 850,
          imageTimeout: 15000,
        
onclone: (clonedDocument) => {
  const style = clonedDocument.createElement("style");

  style.textContent = `
    html,
    body {
      background: #ffffff !important;
      background-image: none !important;
      color: #172033 !important;
    }

    *,
    *::before,
    *::after {
      background-image: none !important;
      box-shadow: none !important;
      text-shadow: none !important;
    }
  `;

  clonedDocument.head.appendChild(style);

  clonedDocument.documentElement.style.setProperty(
    "background",
    "#ffffff",
    "important"
  );

  clonedDocument.body.style.setProperty(
    "background",
    "#ffffff",
    "important"
  );

  clonedDocument.body.style.setProperty(
    "background-image",
    "none",
    "important"
  );

  clonedDocument.querySelectorAll("*").forEach(element => {
    element.style.setProperty("background-image", "none", "important");
    element.style.setProperty("background-color", "transparent", "important");
    element.style.setProperty("box-shadow", "none", "important");
  });

  const printBody = clonedDocument.querySelector(".ink-print-document");

  if (printBody) {
    printBody.style.setProperty(
      "background-color",
      "#ffffff",
      "important"
    );
  }
} // penutup fungsi onclone
}, // penutup objek html2canvas

        jsPDF: {
          unit: "mm",
          format: "a4",
          orientation: "portrait"
        },
        pagebreak: {
          mode: ["css", "legacy"]
        }
      })
      .from(printBody);

    onProgress?.("Membuat PDF...");

    await pdfWorker.toCanvas();
    await pdfWorker.toPdf();
    await pdfWorker.save();

    onProgress?.("File PDF berhasil dibuat.");
    return true;

  } catch (error) {
    console.error("Export PDF gagal:", error);
    throw new Error(error?.message || "Gagal membuat file PDF.");

  } finally {
    iframe.remove();
  }
}
   //excel
  function styleExcelHeader(row) {
    row.height = 30;
    row.eachCell(cell => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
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
        bottom: { style: "thin", color: { argb: "FFCBD5E1" } }
      };
    });
  }

  function prepareExcelSheet(sheet, title, columnCount) {
    sheet.mergeCells(1, 1, 1, columnCount);
    const titleCell = sheet.getCell(1, 1);
    titleCell.value = title;
    titleCell.font = { bold: true, size: 15, color: { argb: "FF1E3A5F" } };
    titleCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.mergeCells(2, 1, 2, columnCount);
    sheet.getCell(2, 1).value = "Pengajuan Tinta | " + new Intl.DateTimeFormat("id-ID", {
      dateStyle: "long",
      timeStyle: "short"
    }).format(new Date());
    sheet.getCell(2, 1).font = { italic: true, color: { argb: "FF64748B" }, size: 9 };
    sheet.getRow(4).height = 32;
    sheet.views = [{ state: "frozen", ySplit: 4 }];
  }

  function styleExcelBody(sheet, headerRow = 4) {
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber <= headerRow) return;
      row.eachCell(cell => {
        cell.alignment = { vertical: "middle" };
        cell.border = {
          bottom: { style: "hair", color: { argb: "FFE2E8F0" } }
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
        top: { style: "thin", color: { argb: "FF64748B" } }
      };
    });
    return row;
  }

  async function exportExcel(data, onProgress) {
    if (!window.ExcelJS) {
      throw new Error(
        "ExcelJS belum tersedia. Periksa koneksi internet kemudian muat ulang aplikasi."
      );
    }

    try {
      const workbook = new window.ExcelJS.Workbook();
      workbook.creator = "GoJak TechOps";
      workbook.title = "Pengajuan Tinta GoJak TechOps";
      workbook.subject = "Rincian kebutuhan tinta printer";
      workbook.created = new Date();

      // SHEET 1 — RINCIAN
      onProgress?.("Membuat sheet 1 dari 3: Rincian...");
      const detail = workbook.addWorksheet("01 Rincian");
      const detailHeaders = [
        "Unit", "Tipe", "Jumlah Printer",
        "BK Qty", "Harga BK", "Subtotal BK",
        "C Qty", "Harga C", "Subtotal C",
        "M Qty", "Harga M", "Subtotal M",
        "Y Qty", "Harga Y", "Subtotal Y",
        "Total Tinta", "Total Biaya"
      ];

      prepareExcelSheet(detail, "RINCIAN PENGAJUAN TINTA", detailHeaders.length);
      detail.addRow([]);
      detail.addRow(detailHeaders);
      styleExcelHeader(detail.getRow(4));

      data.rows.forEach(row => {
        const values = [row.unit, row.type, row.printers];
        COLORS.forEach(color => {
          values.push(
            row.quantities[color],
            PRICES[row.type][color],
            row.quantities[color] * PRICES[row.type][color]
          );
        });
        values.push(getRowBottleCount(row), getRowCost(row));
        detail.addRow(values);
      });

      const detailTotals = ["TOTAL", "", data.countedPrinters];
      COLORS.forEach(color => {
                const qty = data.rows.reduce((sum, row) => sum + row.quantities[color], 0);
        const subtotal = data.rows.reduce(
          (sum, row) => sum + row.quantities[color] * PRICES[row.type][color], 0
        );
        detailTotals.push(qty, "", subtotal);
      });
      detailTotals.push(data.totalBottles, data.totalCost);
      addExcelTotal(detail, detailTotals);

      detail.columns = [
        { width: 22 }, { width: 10 }, { width: 15 },
        { width: 11 }, { width: 16 }, { width: 17 },
        { width: 11 }, { width: 16 }, { width: 17 },
        { width: 11 }, { width: 16 }, { width: 17 },
        { width: 11 }, { width: 16 }, { width: 17 },
        { width: 15 }, { width: 20 }
      ];
      [5, 6, 8, 9, 11, 12, 14, 15, 17].forEach(col => {
        detail.getColumn(col).numFmt = '"Rp" #,##0';
      });
      [4, 7, 10, 13, 16].forEach(col => {
        detail.getColumn(col).numFmt = "#,##0";
      });
      detail.autoFilter = { from: "A4", to: "Q4" };
      styleExcelBody(detail);

      // SHEET 2 — REKAPITULASI
      onProgress?.("Membuat sheet 2 dari 3: Rekapitulasi...");
      const recap = workbook.addWorksheet("02 Rekapitulasi");
      const recapHeaders = [
        "Tipe", "Jumlah Printer",
        "BK Qty", "Harga BK", "Subtotal BK",
        "C Qty", "Harga C", "Subtotal C",
        "M Qty", "Harga M", "Subtotal M",
        "Y Qty", "Harga Y", "Subtotal Y",
        "Total Tinta", "Total Biaya"
      ];

      prepareExcelSheet(recap, "REKAPITULASI KEBUTUHAN TINTA", recapHeaders.length);
      recap.addRow([]);
      recap.addRow(recapHeaders);
      styleExcelHeader(recap.getRow(4));

      data.typeSummary.forEach(item => {
        const values = [item.type, item.printers];
        COLORS.forEach(color => {
          values.push(
            item.quantities[color],
            PRICES[item.type][color],
            item.quantities[color] * PRICES[item.type][color]
          );
        });
        values.push(
          COLORS.reduce((sum, color) => sum + item.quantities[color], 0),
          item.total
        );
        recap.addRow(values);
      });

      const recapTotals = ["TOTAL", data.countedPrinters];
      COLORS.forEach(color => {
        const qty = data.rows.reduce((sum, row) => sum + row.quantities[color], 0);
        const subtotal = data.rows.reduce(
          (sum, row) => sum + row.quantities[color] * PRICES[row.type][color], 0
        );
        recapTotals.push(qty, "", subtotal);
      });
      recapTotals.push(data.totalBottles, data.totalCost);
      addExcelTotal(recap, recapTotals);

      recap.columns = recapHeaders.map((header, index) => ({
        width: index === 0 ? 12 : index === 1 ? 16 : 16
      }));
      [4, 5, 7, 8, 10, 11, 13, 14, 16].forEach(col => {
        recap.getColumn(col).numFmt = '"Rp" #,##0';
      });
      [3, 6, 9, 12, 15].forEach(col => {
        recap.getColumn(col).numFmt = "#,##0";
      });
      recap.autoFilter = { from: "A4", to: "P4" };
      styleExcelBody(recap);

      // SHEET 3 — RINGKASAN EMPAT TAHAP
      onProgress?.("Membuat sheet 3 dari 3: Ringkasan Tahap...");
      const stageSheet = workbook.addWorksheet("03 Ringkasan Tahap");
      const stageHeaders = [
        "Tahap", "Tipe Tinta", "BK", "C", "M", "Y", "Total Tinta", "Total Biaya"
      ];

      prepareExcelSheet(stageSheet, "RINGKASAN PEMBELIAN EMPAT TAHAP", stageHeaders.length);
      stageSheet.addRow([]);
      stageSheet.addRow(stageHeaders);
      styleExcelHeader(stageSheet.getRow(4));

      STAGE_NAMES.forEach((stageName, stageIndex) => {
        const summary = getStageTypeSummary(data.rows, stageIndex);
        summary.forEach(item => {
          stageSheet.addRow([
            stageName,
            item.type,
            item.quantities.BK,
            item.quantities.C,
            item.quantities.M,
            item.quantities.Y,
            COLORS.reduce((sum, color) => sum + item.quantities[color], 0),
            item.total
          ]);
        });

        const totalColor = color => summary.reduce(
          (sum, item) => sum + item.quantities[color], 0
        );
        const totalBottles = COLORS.reduce((sum, color) => sum + totalColor(color), 0);
        const totalCost = summary.reduce((sum, item) => sum + item.total, 0);

        const totalRow = stageSheet.addRow([
          `${stageName} TOTAL`, "",
          totalColor("BK"), totalColor("C"), totalColor("M"), totalColor("Y"),
          totalBottles, totalCost
        ]);
        totalRow.font = { bold: true };
        totalRow.eachCell(cell => {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFE8F0FA" }
          };
        });
      });

      stageSheet.columns = [
        { width: 20 }, { width: 15 }, { width: 12 }, { width: 12 },
        { width: 12 }, { width: 12 }, { width: 16 }, { width: 20 }
      ];
      stageSheet.getColumn(8).numFmt = '"Rp" #,##0';
      [3, 4, 5, 6, 7].forEach(col => {
        stageSheet.getColumn(col).numFmt = "#,##0";
      });
      styleExcelBody(stageSheet);

      onProgress?.("Menggabungkan seluruh sheet dan membuat file Excel...");
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Pengajuan_Tinta_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      onProgress?.("File Excel berhasil dibuat.");

    } catch (error) {
      console.error("Export Excel gagal:", error);
      throw error;
    }
  }

  // Dipanggil oleh tombol PDF dan Excel yang sudah tersedia di halaman Inventory.
  async function run(format, options = {}) {
    if (!isAdmin()) {
      throw new Error("Ekspor kebutuhan tinta hanya dapat digunakan Admin.");
    }

    if (state.loading) {
      throw new Error("Proses ekspor sedang berjalan.");
    }

    state.loading = true;

    try {
      const data = await loadData(options.onProgress);

      if (format === "pdf") {
        await exportPDF(data, options.onProgress);
        return true;
      }

      if (format === "excel") {
        await exportExcel(data, options.onProgress);
        return true;
      }

      throw new Error("Format ekspor tidak dikenal.");
    } finally {
      state.loading = false;
    }
  }

  window.TechOpsInkExport = { run };
})();
