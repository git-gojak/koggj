
/* =========================================================
   GOJAK TECHOPS — QR GENERATOR
   Generator QR stiker langsung di browser.

   - Admin saja.
   - Data komputer dan printer dari TechOps API.
   - QR berisi serial perangkat.
   - Ikon monitor dan printer dari icons/ui.svg.
   - QR rounded, error correction H.
   - PDF terpisah untuk komputer dan printer.
   - A4, 10 kolom x 11 baris.
   - Ukuran stiker 18.8 x 25.5 mm.
   - Tidak menggunakan Python Bridge.
   ========================================================= */

(function () {
  "use strict";

  const CONFIG = {
    qrLibrary:
      "https://cdn.jsdelivr.net/npm/qr-code-styling@1.9.2/lib/qr-code-styling.js",

    pdfLibrary:
      "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js",

    pageWidth: 210,
    pageHeight: 297,

    marginLeft: 4,
    marginTop: 4,

    stickerWidth: 18.8,
    stickerHeight: 25.5,

    gapX: 1.5,
    gapY: 1.2,

    columns: 10,
    rowsPerPage: 11,

    qrSize: 512,
    qrMargin: 20
  };

  const state = {
    root: null,

    computers: [],
    printers: [],

    selected: {
      computers: new Set(),
      printers: new Set()
    },

    query: {
      computers: "",
      printers: ""
    },

    loaded: false,
    loading: false,
    busy: false,

    librariesReady: false
  };

  const $ = (selector, root = document) =>
    root.querySelector(selector);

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

  function isAdmin() {
    return window.TechOpsAuth?.authenticated === true;
  }

  function countLabel(value) {
    return Number(value || 0).toLocaleString("id-ID");
  }

  function normalizeRows(value) {
    let current = value;

    for (let i = 0; i < 5; i++) {
      if (Array.isArray(current)) return current;

      if (current && Array.isArray(current.items)) {
        current = current.items;
        continue;
      }

      if (current && Array.isArray(current.data)) {
        current = current.data;
        continue;
      }

      break;
    }

    return [];
  }

  function serialOf(row) {
    return String(row?.serial ?? "").trim();
  }

  function nameOf(row, type) {
    if (type === "computers") {
      return String(
        row?.komputer ??
        row?.nama_komputer ??
        row?.computer_name ??
        ""
      ).trim();
    }

    return String(row?.unit ?? "").trim();
  }

  function statusOf(row) {
    return String(row?.status ?? "").trim() || "Aktif";
  }

  function showMessage(id, message, isError = false) {
    const target = $(`#${id}`, state.root);

    if (!target) return;

    target.textContent = message;

    target.classList.toggle("auth-error", isError);
  }


  // =======================================================
  // PEMUATAN LIBRARY QR DAN PDF
  // Dengan URL cadangan jika CDN utama gagal.
  // =======================================================

  function loadScript(url, globalCheck, libraryName) {
    if (globalCheck()) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const script = document.createElement("script");

      script.src = url;
      script.async = true;
      script.dataset.qrgLibrary = url;

      const timeout = setTimeout(() => {
        script.remove();
        reject(new Error(
          `${libraryName}: waktu pemuatan habis.`
        ));
      }, 20000);

      script.onload = () => {
        clearTimeout(timeout);

        if (globalCheck()) {
          resolve();
        } else {
          script.remove();
          reject(new Error(
            `${libraryName}: fungsi tidak ditemukan.`
          ));
        }
      };

      script.onerror = () => {
        clearTimeout(timeout);
        script.remove();

        reject(new Error(
          `${libraryName}: CDN tidak dapat diakses.`
        ));
      };

      document.head.appendChild(script);
    });
  }

  async function loadLibraries() {
    if (state.librariesReady) return;

    const libraries = [
      {
        name: "Library QR",
        check: () =>
          typeof window.QRCodeStyling === "function",
        urls: [
          "https://cdn.jsdelivr.net/npm/qr-code-styling@1.9.2/lib/qr-code-styling.js",
          "https://unpkg.com/qr-code-styling@1.9.2/lib/qr-code-styling.js"
        ]
      },
      {
        name: "Library PDF",
        check: () =>
          typeof window.jspdf?.jsPDF === "function",
        urls: [
          "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js",
          "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js",
          "https://unpkg.com/jspdf@2.5.2/dist/jspdf.umd.min.js"
        ]
      }
    ];

    for (const library of libraries) {
      if (library.check()) continue;

      let loaded = false;
      let lastError = null;

      for (const url of library.urls) {
        try {
          await loadScript(
            url,
            library.check,
            library.name
          );

          loaded = true;
          break;

        } catch (error) {
          lastError = error;
          console.warn(
            `${library.name} gagal dari ${url}`,
            error
          );
        }
      }

      if (!loaded) {
        throw new Error(
          `${library.name} gagal dimuat dari semua CDN. ` +
          (lastError?.message || "")
        );
      }
    }

    state.librariesReady = true;
  }

  // =======================================================
  // DATA PERANGKAT
  // =======================================================

  function buildDeviceRows(computers, printers) {
    const all = [
      ...computers.map(row => ({
        type: "computers",
        row
      })),

      ...printers.map(row => ({
        type: "printers",
        row
      }))
    ];

    const serialCounts = new Map();

    all.forEach(item => {
      const serial = serialOf(item.row);

      if (!serial) return;

      const key = serial.toLocaleLowerCase("id-ID");

      serialCounts.set(
        key,
        (serialCounts.get(key) || 0) + 1
      );
    });

    function mapRows(rows, type) {
      return rows.map(row => {
        const serial = serialOf(row);
        const name = nameOf(row, type);

        const key = serial.toLocaleLowerCase("id-ID");

        let problem = "";

        if (!serial) {
          problem = "Serial kosong";
        } else if ((serialCounts.get(key) || 0) > 1) {
          problem = "Serial duplikat";
        } else if (!name) {
          problem = type === "computers"
            ? "Nama komputer kosong"
            : "Unit printer kosong";
        }

        return {
          serial,
          name,
          status: statusOf(row),
          problem
        };
      });
    }

    return {
      computers: mapRows(computers, "computers"),
      printers: mapRows(printers, "printers")
    };
  }

  function validRows(type) {
    return state[type].filter(row => !row.problem);
  }

  function selectedRows(type) {
    return validRows(type)
      .filter(row => state.selected[type].has(row.serial))
      .map(row => ({
        serial: row.serial,
        name: row.name
      }));
  }

  async function loadInventory() {
    if (!isAdmin()) {
      showMessage(
        "qrg-data-status",
        "Fitur ini hanya dapat digunakan Admin.",
        true
      );
      return;
    }

    if (state.loading) return;

    state.loading = true;

    state.selected.computers.clear();
    state.selected.printers.clear();

    const status = $("#qrg-data-status", state.root);

    if (status) {
      status.textContent =
        "Memuat data komputer dan printer dari TechOps...";
    }

    updateControls();

    try {
      const sessionValid =
        await window.TechOpsAPI.validateSession();

      if (sessionValid !== true) {
        throw new Error(
          "Sesi Admin tidak valid. Silakan login kembali."
        );
      }

      const [computerData, printerData] = await Promise.all([
        window.TechOpsAPI.get("computers.list", {
          includeArchived: true
        }),

        window.TechOpsAPI.get("printers.list", {
          includeArchived: true
        })
      ]);

      const mapped = buildDeviceRows(
        normalizeRows(computerData),
        normalizeRows(printerData)
      );

      state.computers = mapped.computers;
      state.printers = mapped.printers;
      state.loaded = true;

      const invalidCount =
        state.computers.filter(row => row.problem).length +
        state.printers.filter(row => row.problem).length;

      if (status) {
        status.textContent =
          `Data berhasil dimuat: ` +
          `${countLabel(state.computers.length)} komputer dan ` +
          `${countLabel(state.printers.length)} printer. ` +
          `${countLabel(invalidCount)} data tidak dapat dipilih.`;
      }

      drawLists();

    } catch (error) {
      state.loaded = false;

      if (status) {
        status.textContent =
          error.message || "Gagal memuat data perangkat.";
      }

      console.error("QR Generator load:", error);

    } finally {
      state.loading = false;
      updateControls();
    }
  }

  // =======================================================
  // TAMPILAN DAFTAR PERANGKAT
  // =======================================================

  function renderDeviceList(type) {
    const target = $(`#qrg-${type}-list`, state.root);

    if (!target) return;

    const query = state.query[type]
      .toLocaleLowerCase("id-ID")
      .trim();

    const filtered = state[type].filter(row => {
      const searchable = [
        row.serial,
        row.name,
        row.status,
        row.problem
      ].join(" ").toLocaleLowerCase("id-ID");

      return searchable.includes(query);
    });

    if (!filtered.length) {
      target.innerHTML = `
        <div class="empty-state">
          Tidak ada perangkat yang sesuai pencarian.
        </div>
      `;
      return;
    }

    target.innerHTML = filtered.map(row => {
      const checked =
        state.selected[type].has(row.serial);

      const archived =
        row.status.toLocaleLowerCase("id-ID") === "arsip";

      return `
        <label class="maintenance-detail-field">
          <input
            type="checkbox"
            data-qrg-check="${type}"
            data-serial="${escapeHTML(row.serial)}"
            ${checked ? "checked" : ""}
            ${row.problem ? "disabled" : ""}
          >

          <span>
            <strong>
              ${escapeHTML(row.serial || "Serial kosong")}
            </strong>

            <span>
              ${escapeHTML(row.name || "Nama/Unit kosong")}
            </span>

            <span class="inventory-status ${archived ? "archived" : "active"}">
              ${escapeHTML(row.status)}
            </span>

            ${row.problem ? `
              <span class="auth-error">
                ${escapeHTML(row.problem)}
              </span>
            ` : ""}
          </span>
        </label>
      `;
    }).join("");
  }

  function updateSummary(type) {
    const total = state[type].length;
    const valid = validRows(type).length;
    const selected = state.selected[type].size;
    const invalid = total - valid;

    const summary = $(`#qrg-${type}-summary`, state.root);

    if (summary) {
      summary.textContent =
        `Total: ${countLabel(total)} · ` +
        `Bisa dipilih: ${countLabel(valid)} · ` +
        `Perlu diperiksa: ${countLabel(invalid)} · ` +
        `Dipilih: ${countLabel(selected)}`;
    }

    const selectAll = $(
      `[data-qrg-action="select-all"][data-type="${type}"]`,
      state.root
    );

    const clear = $(
      `[data-qrg-action="clear"][data-type="${type}"]`,
      state.root
    );

    if (selectAll) {
      selectAll.disabled =
        state.busy ||
        valid === 0 ||
        selected === valid;
    }

    if (clear) {
      clear.disabled =
        state.busy || selected === 0;
    }
  }

  function updateGenerateButton() {
    const total =
      selectedRows("computers").length +
      selectedRows("printers").length;

    const count = $("#qrg-selected-total", state.root);
    const button = $("#qrg-generate", state.root);

    if (count) {
      count.textContent = countLabel(total);
    }

    if (button) {
      button.disabled =
        state.busy ||
        !state.loaded ||
        !isAdmin() ||
        total === 0;
    }
  }

  function drawLists() {
    renderDeviceList("computers");
    renderDeviceList("printers");

    updateSummary("computers");
    updateSummary("printers");

    updateGenerateButton();
  }

  function updateControls() {
    const reload = $(
      '[data-qrg-action="reload-data"]',
      state.root
    );

    if (reload) {
      reload.disabled =
        state.busy ||
        state.loading ||
        !isAdmin();
    }

    updateSummary("computers");
    updateSummary("printers");
    updateGenerateButton();
  }

  // =======================================================
  // TAMPILAN HALAMAN
  // =======================================================

  function renderPage() {
    if (!state.root) return;

    state.root.innerHTML = `
      <div class="inventory-page">

        <div class="inventory-heading">
          <div>
            <span class="inventory-eyebrow">
              GOJAK TECHOPS · QR GENERATOR
            </span>

            <h2>Pembuatan QR Stiker Perangkat</h2>

            <p>
              Pilih perangkat dari data TechOps,
              lalu buat PDF stiker QR.
            </p>
          </div>

          <button
            class="inventory-button"
            type="button"
            data-qrg-action="reload-data"
          >
            Muat Ulang Data
          </button>
        </div>

        <div class="glass-card">
          <div class="section-heading">
            <div>
              <h3>Data Perangkat</h3>
              <p>
                Data komputer dan printer dimuat langsung
                dari TechOps. Perangkat Arsip juga ditampilkan.
                Tidak ada perangkat yang dipilih otomatis.
              </p>
            </div>
          </div>

          <div
            id="qrg-data-status"
            class="inventory-summary"
          >
            Data belum dimuat.
          </div>
        </div>

        <section class="glass-card">
          <div class="inventory-heading">
            <div>
              <h3>QR Komputer</h3>
              <p>
                QR berisi serial komputer.
                Label menampilkan serial dan nama komputer.
              </p>
            </div>

            <div>
              <button
                class="inventory-button"
                type="button"
                data-qrg-action="select-all"
                data-type="computers"
              >
                Pilih Semua
              </button>

              <button
                class="inventory-button"
                type="button"
                data-qrg-action="clear"
                data-type="computers"
              >
                Hapus Pilihan
              </button>
            </div>
          </div>

          <div class="inventory-toolbar">
            <input
              class="inventory-search"
              type="search"
              data-qrg-search="computers"
              placeholder="Cari serial atau nama komputer..."
              autocomplete="off"
            >
          </div>

          <div
            id="qrg-computers-summary"
            class="inventory-summary"
          >
            Belum ada data.
          </div>

          <div id="qrg-computers-list">
            <div class="empty-state">
              Data komputer belum dimuat.
            </div>
          </div>
        </section>

        <section class="glass-card">
          <div class="inventory-heading">
            <div>
              <h3>QR Printer</h3>
              <p>
                QR berisi serial printer.
                Label menampilkan serial dan unit printer.
              </p>
            </div>

            <div>
              <button
                class="inventory-button"
                type="button"
                data-qrg-action="select-all"
                data-type="printers"
              >
                Pilih Semua
              </button>

              <button
                class="inventory-button"
                type="button"
                data-qrg-action="clear"
                data-type="printers"
              >
                Hapus Pilihan
              </button>
            </div>
          </div>

          <div class="inventory-toolbar">
            <input
              class="inventory-search"
              type="search"
              data-qrg-search="printers"
              placeholder="Cari serial atau unit printer..."
              autocomplete="off"
            >
          </div>

          <div
            id="qrg-printers-summary"
            class="inventory-summary"
          >
            Belum ada data.
          </div>

          <div id="qrg-printers-list">
            <div class="empty-state">
              Data printer belum dimuat.
            </div>
          </div>
        </section>

        <div class="glass-card">
          <div class="section-heading">
            <div>
              <h3>Hasil Pembuatan PDF</h3>
              <p>
                Perangkat dipilih:
                <strong id="qrg-selected-total">0</strong>
              </p>
            </div>
          </div>

          <button
            id="qrg-generate"
            class="inventory-button inventory-primary"
            type="button"
            data-qrg-action="generate"
            disabled
          >
            Buat PDF Terpilih
          </button>

          <div
            id="qrg-result"
            class="empty-state"
          >
            Belum ada PDF yang dibuat.
          </div>
        </div>

      </div>
    `;

    drawLists();
    updateControls();
  }

  // =======================================================
  // IKON DARI ICONS/UI.SVG
  // =======================================================

  async function createIconDataURL(symbolId) {
    const response = await fetch("./icons/ui.svg", {
      cache: "no-cache"
    });

    if (!response.ok) {
      throw new Error("File ikon TechOps tidak dapat dimuat.");
    }

    const spriteText = await response.text();

    const parsed = new DOMParser().parseFromString(
      spriteText,
      "image/svg+xml"
    );

    const symbol = parsed.querySelector(
      `symbol#${symbolId}`
    );

    if (!symbol) {
      throw new Error(
        `Ikon ${symbolId} tidak ditemukan di icons/ui.svg.`
      );
    }

    const viewBox =
      symbol.getAttribute("viewBox") || "0 0 24 24";

    const svg = `
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="256"
        height="256"
        viewBox="${escapeHTML(viewBox)}"
        fill="none"
        stroke="#111827"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        ${symbol.innerHTML}
      </svg>
    `;

    const blob = new Blob([svg], {
      type: "image/svg+xml;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);

    try {
      const image = new Image();

      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(
          new Error(`Ikon ${symbolId} gagal diproses.`)
        );

        image.src = url;
      });

      const canvas = document.createElement("canvas");

      canvas.width = 256;
      canvas.height = 256;

      const context = canvas.getContext("2d");

      context.drawImage(image, 0, 0, 256, 256);

      return canvas.toDataURL("image/png");

    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // =======================================================
  // PEMBUATAN QR
  // =======================================================

  async function createQRImage(serial, label, iconDataURL) {
    const qr = new window.QRCodeStyling({
      width: CONFIG.qrSize,
      height: CONFIG.qrSize,

      type: "canvas",
      data: serial,

      margin: CONFIG.qrMargin,

      qrOptions: {
        errorCorrectionLevel: "H"
      },

      dotsOptions: {
        color: "#111111",
        type: "rounded"
      },

      cornersSquareOptions: {
        color: "#111111",
        type: "extra-rounded"
      },

      cornersDotOptions: {
        color: "#111111",
        type: "dot"
      },

      backgroundOptions: {
        color: "#ffffff"
      },

      image: iconDataURL,

      imageOptions: {
        hideBackgroundDots: true,
        imageSize: 0.18,
        margin: 5,
        crossOrigin: "anonymous"
      }
    });

    const qrBlob = await qr.getRawData("png");

    if (!qrBlob) {
      throw new Error("Gagal membuat gambar QR.");
    }

    const qrURL = URL.createObjectURL(qrBlob);

    try {
      const qrImage = new Image();

      await new Promise((resolve, reject) => {
        qrImage.onload = resolve;
        qrImage.onerror = () => reject(
          new Error("Gambar QR tidak dapat dibaca.")
        );

        qrImage.src = qrURL;
      });

      return composeStickerImage(
        qrImage,
        serial,
        label
      );

    } finally {
      URL.revokeObjectURL(qrURL);
    }
  }

  // =======================================================
  // KOMPOSISI QR + LABEL
  // Meniru komposisi qr.py:
  // QR persegi + ruang label 120 px.
  // =======================================================

  function composeStickerImage(qrImage, serial, label) {
    const qrWidth = qrImage.width;
    const qrHeight = qrImage.height;

    const labelPadding = 120;

    const canvas = document.createElement("canvas");

    canvas.width = qrWidth;
    canvas.height = qrHeight + labelPadding;

    const context = canvas.getContext("2d");

    context.fillStyle = "#ffffff";

    context.fillRect(
      0,
      0,
      canvas.width,
      canvas.height
    );

    context.drawImage(
      qrImage,
      0,
      0,
      qrWidth,
      qrHeight
    );

    function fitFont(text, maxWidth, initialSize) {
      let size = initialSize;

      while (size >= 8) {
        context.font = `bold ${size}px Arial`;

        if (context.measureText(text).width <= maxWidth) {
          return size;
        }

        size -= 2;
      }

      return 8;
    }

    const maxTextWidth = qrWidth * 0.96;

    const serialFontSize = fitFont(
      serial,
      maxTextWidth,
      36
    );

    const labelFontSize = fitFont(
      label,
      maxTextWidth,
      28
    );

    context.fillStyle = "#000000";
    context.textAlign = "center";
    context.textBaseline = "alphabetic";

    context.font = `bold ${serialFontSize}px Arial`;

    const serialMetrics = context.measureText(serial);

    const serialHeight =
      serialMetrics.actualBoundingBoxAscent +
      serialMetrics.actualBoundingBoxDescent;

    context.fillText(
      serial,
      qrWidth / 2,
      qrHeight + 6 + serialHeight * 0.75
    );

    context.font = `bold ${labelFontSize}px Arial`;

    context.fillText(
      label,
      qrWidth / 2,
      qrHeight + serialHeight + 16 + labelFontSize
    );

    return canvas.toDataURL("image/png");
  }

  // =======================================================
  // PEMBUATAN PDF
  // =======================================================

  async function generatePDF(type, rows, iconDataURL) {
    if (!rows.length) return null;

    const JsPDF = window.jspdf.jsPDF;

    const pdf = new JsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true
    });

    const perPage =
      CONFIG.columns * CONFIG.rowsPerPage;

    for (let index = 0; index < rows.length; index++) {
      if (index > 0 && index % perPage === 0) {
        pdf.addPage("a4", "portrait");
      }

      const item = rows[index];

      const stickerImage = await createQRImage(
        item.serial,
        item.name,
        iconDataURL
      );

      const position = index % perPage;

      const col = position % CONFIG.columns;
      const row = Math.floor(position / CONFIG.columns);

      const x =
        CONFIG.marginLeft +
        col * (CONFIG.stickerWidth + CONFIG.gapX);

      const y =
        CONFIG.pageHeight -
        CONFIG.marginTop -
        (row + 1) * CONFIG.stickerHeight -
        row * CONFIG.gapY;

      pdf.addImage(
        stickerImage,
        "PNG",
        x,
        y,
        CONFIG.stickerWidth,
        CONFIG.stickerHeight,
        undefined,
        "FAST"
      );

      pdf.setLineWidth(0.25);
      pdf.setDrawColor(100, 100, 100);
      pdf.setLineDashPattern([1, 1], 0);

      pdf.rect(
        x,
        y,
        CONFIG.stickerWidth,
        CONFIG.stickerHeight
      );
    }

    pdf.setLineDashPattern([], 0);

    const filename = type === "computers"
      ? "Cetak_Stiker_Komputer.pdf"
      : "Cetak_Stiker_Printer.pdf";

    pdf.save(filename);

    return {
      filename,
      count: rows.length,
      pages: Math.ceil(rows.length / perPage)
    };
  }

  async function generateSelectedPDF() {
    if (!isAdmin()) {
      throw new Error(
        "Fitur ini hanya dapat digunakan Admin."
      );
    }

    if (!state.loaded) {
      throw new Error(
        "Muat data perangkat terlebih dahulu."
      );
    }

    const computers = selectedRows("computers");
    const printers = selectedRows("printers");

    if (!computers.length && !printers.length) {
      throw new Error(
        "Pilih minimal satu komputer atau printer."
      );
    }

    const result = $("#qrg-result", state.root);

    if (result) {
      result.textContent =
        "Menyiapkan library QR dan PDF...";
    }

    await loadLibraries();

    const results = [];

    if (computers.length) {
      if (result) {
        result.textContent =
          "Membuat PDF stiker komputer...";
      }

      const icon = await createIconDataURL("monitor");

      const computerPDF = await generatePDF(
        "computers",
        computers,
        icon
      );

      if (computerPDF) {
        results.push(computerPDF);
      }
    }

    if (printers.length) {
      if (result) {
        result.textContent =
          "Membuat PDF stiker printer...";
      }

      const icon = await createIconDataURL("printer");

      const printerPDF = await generatePDF(
        "printers",
        printers,
        icon
      );

      if (printerPDF) {
        results.push(printerPDF);
      }
    }

    if (result) {
      result.innerHTML = `
        <div class="inventory-status active">
          PDF berhasil dibuat.
        </div>

        ${results.map(item => `
          <div class="maintenance-detail-field">
            <strong>${escapeHTML(item.filename)}</strong>

            <span>
              ${countLabel(item.count)} stiker ·
              ${countLabel(item.pages)} halaman
            </span>
          </div>
        `).join("")}
      `;
    }
  }

  // =======================================================
  // AKSI
  // =======================================================

  function setBusy(value) {
    state.busy = value;

    state.root
      .querySelectorAll("[data-qrg-action]")
      .forEach(button => {
        button.disabled = !!value;
      });

    updateControls();
  }

  async function runAction(action, type) {
    if (state.busy) return;

    if (action === "reload-data") {
      await loadInventory();
      return;
    }

    if (action === "select-all") {
      validRows(type).forEach(row => {
        state.selected[type].add(row.serial);
      });

      drawLists();
      return;
    }

    if (action === "clear") {
      state.selected[type].clear();

      drawLists();
      return;
    }

    if (action !== "generate") return;

    setBusy(true);

    try {
      await generateSelectedPDF();

    } catch (error) {
      console.error("QR Generator:", error);

      const result = $("#qrg-result", state.root);

      if (result) {
        result.textContent =
          error.message || "Gagal membuat PDF.";
      }

    } finally {
      setBusy(false);
    }
  }

  // =======================================================
  // EVENT
  // =======================================================

  function bindEvents() {
    state.root.addEventListener("click", event => {
      const button = event.target.closest(
        "[data-qrg-action]"
      );

      if (!button || button.disabled) return;

      event.preventDefault();

      runAction(
        button.dataset.qrgAction,
        button.dataset.type || ""
      );
    });

    state.root.addEventListener("input", event => {
      const input = event.target.closest(
        "[data-qrg-search]"
      );

      if (!input) return;

      const type = input.dataset.qrgSearch;

      state.query[type] = input.value;

      renderDeviceList(type);
    });

    state.root.addEventListener("change", event => {
      const checkbox = event.target.closest(
        "[data-qrg-check]"
      );

      if (!checkbox) return;

      const type = checkbox.dataset.qrgCheck;
      const serial = checkbox.dataset.serial;

      if (checkbox.checked) {
        state.selected[type].add(serial);
      } else {
        state.selected[type].delete(serial);
      }

      updateSummary(type);
      updateGenerateButton();
    });

    document.addEventListener(
      "techops:pagechange",
      event => {
        if (
          event.detail?.page === "qr-generator" &&
          isAdmin() &&
          !state.loaded
        ) {
          loadInventory();
        }
      }
    );

    document.addEventListener(
      "techops:authchange",
      event => {
        if (event.detail?.authenticated) {
          return;
        }

        state.computers = [];
        state.printers = [];

        state.selected.computers.clear();
        state.selected.printers.clear();

        state.loaded = false;

        if (
          window.TechOps?.getActivePage?.() === "qr-generator"
        ) {
          renderPage();
        }
      }
    );
  }

  // =======================================================
  // INISIALISASI
  // =======================================================

  function initialize() {
    state.root = $("#qrGeneratorRoot");

    if (!state.root) return;

    renderPage();
    bindEvents();

    if (
      window.TechOps?.getActivePage?.() === "qr-generator" &&
      isAdmin()
    ) {
      loadInventory();
    }
  }

  document.addEventListener(
    "DOMContentLoaded",
    initialize
  );

})();
