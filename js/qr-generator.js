
(function () {
  "use strict";

  const BRIDGE_URL = "http://127.0.0.1:47832";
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
    bridgeToken: "",
    bridgeConnected: false,
    scriptUploaded: false,
    scriptHash: "",
    outputFolder: "",
    busy: false
  };

  const $ = (selector, root = document) =>
    root.querySelector(selector);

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
    const status = String(row?.status ?? "").trim();
    return status || "Aktif";
  }

  function buildDeviceRows(computers, printers) {
    const all = [
      ...computers.map(row => ({ type: "computers", row })),
      ...printers.map(row => ({ type: "printers", row }))
    ];

    const counts = new Map();

    all.forEach(item => {
      const serial = serialOf(item.row);
      if (!serial) return;

      const key = serial.toLocaleLowerCase("id-ID");
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    function mapRows(rows, type) {
      return rows.map(row => {
        const serial = serialOf(row);
        const name = nameOf(row, type);
        const key = serial.toLocaleLowerCase("id-ID");
        let problem = "";

        if (!serial) {
          problem = "Serial kosong";
        } else if ((counts.get(key) || 0) > 1) {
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

  function selectedRows(type) {
    return state[type].filter(row =>
      !row.problem && state.selected[type].has(row.serial)
    ).map(row => ({
      serial: row.serial,
      name: row.name
    }));
  }

  function validRows(type) {
    return state[type].filter(row => !row.problem);
  }

  function countLabel(value) {
    return Number(value || 0).toLocaleString("id-ID");
  }

  function renderDeviceList(type) {
    const target = $(`#qrg-${type}-list`, state.root);
    if (!target) return;

    const query = state.query[type].toLocaleLowerCase("id-ID").trim();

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
          Tidak ada perangkat yang sesuai dengan pencarian.
        </div>
      `;
      return;
    }

    target.innerHTML = filtered.map(row => {
      const checked = state.selected[type].has(row.serial);
      const archived = row.status.toLocaleLowerCase("id-ID") === "arsip";

      return `
        <label
          class="maintenance-detail-field"
          style="align-items:flex-start;cursor:${row.problem ? "not-allowed" : "pointer"};opacity:${row.problem ? ".58" : "1"}"
        >
          <input
            type="checkbox"
            data-qrg-check="${type}"
            data-serial="${escapeHTML(row.serial)}"
            ${checked ? "checked" : ""}
            ${row.problem ? "disabled" : ""}
            style="width:17px;height:17px;flex:0 0 17px;margin:2px 0 0;accent-color:var(--blue-light)"
          >

          <span style="display:block;min-width:0;flex:1">
            <strong style="display:block;overflow-wrap:anywhere">
              ${escapeHTML(row.serial || "Serial belum tersedia")}
            </strong>

            <span style="display:block;margin-top:4px;color:var(--text-secondary);font-size:12px;overflow-wrap:anywhere">
              ${escapeHTML(row.name || "Nama/Unit belum tersedia")}
            </span>

            <span style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:8px">
              <span class="inventory-status ${archived ? "archived" : "active"}">
                ${escapeHTML(row.status)}
              </span>
              ${row.problem ? `
                <span style="color:#ff9b9b;font-size:10px;font-weight:700">
                  ${escapeHTML(row.problem)}
                </span>
              ` : ""}
            </span>
          </span>
        </label>
      `;
    }).join("");
  }

  function updateSummary(type) {
    const valid = validRows(type).length;
    const selected = state.selected[type].size;
    const total = state[type].length;
    const invalid = total - valid;

    const summary = $(`#qrg-${type}-summary`, state.root);
    if (summary) {
      summary.innerHTML = `
        <span>Total: <strong>${countLabel(total)}</strong></span>
        <span>Bisa dipilih: <strong>${countLabel(valid)}</strong></span>
        <span>Perlu diperiksa: <strong>${countLabel(invalid)}</strong></span>
        <span>Dipilih: <strong>${countLabel(selected)}</strong></span>
      `;
    }

    const selectAll = $(`[data-qrg-action="select-all"][data-type="${type}"]`, state.root);
    if (selectAll) {
      selectAll.disabled = valid === 0 || selected === valid;
    }

    const clear = $(`[data-qrg-action="clear"][data-type="${type}"]`, state.root);
    if (clear) clear.disabled = selected === 0;
  }

  function updateGenerateButton() {
    const computerCount = selectedRows("computers").length;
    const printerCount = selectedRows("printers").length;
    const total = computerCount + printerCount;

    const button = $("#qrg-generate", state.root);
    const count = $("#qrg-selected-total", state.root);

    if (count) count.textContent = countLabel(total);
    if (button) {
      button.disabled =
        state.busy ||
        total === 0 ||
        !state.bridgeConnected ||
        !state.scriptUploaded ||
        !state.outputFolder;
    }
  }

  function drawLists() {
    renderDeviceList("computers");
    renderDeviceList("printers");
    updateSummary("computers");
    updateSummary("printers");
    updateGenerateButton();
  }

  function renderPage() {
    if (!state.root) return;

    state.root.innerHTML = `
      <div class="inventory-page">

        <div class="inventory-heading">
          <div>
            <span class="inventory-eyebrow">GOJAK TECHOPS · QR GENERATOR</span>
            <h2>Pembuatan QR Stiker Perangkat</h2>
            <p>Ambil data langsung dari TechOps, pilih perangkat, lalu buat PDF terpisah.</p>
          </div>

          <button
            class="inventory-button"
            type="button"
            data-qrg-action="reload-data"
            ${state.loading || !isAdmin() ? "disabled" : ""}
          >
            Muat Ulang Data
          </button>
        </div>

        <div class="glass-card" style="padding:16px">
          <div class="section-heading">
            <div>
              <h3>Koneksi Python Lokal</h3>
              <p>Jalankan QR Bridge di komputer Windows yang digunakan untuk membuka TechOps.</p>
            </div>
          </div>

          <div style="display:flex;gap:9px;flex-wrap:wrap;margin-top:12px">
            <input
              id="qrg-token"
              class="inventory-search"
              type="password"
              autocomplete="off"
              placeholder="Tempel token dari jendela QR Bridge"
              value="${escapeHTML(state.bridgeToken)}"
              style="min-width:220px;flex:1"
            >

            <button
              class="inventory-button inventory-primary"
              type="button"
              data-qrg-action="connect-bridge"
              ${state.busy ? "disabled" : ""}
            >
              Hubungkan
            </button>
          </div>

          <div id="qrg-bridge-status" class="inventory-summary" style="margin-top:10px">
            ${state.bridgeConnected ? "Terhubung ke QR Bridge lokal." : "Belum terhubung."}
          </div>

          <div style="display:flex;gap:9px;flex-wrap:wrap;margin-top:14px">
            <label class="inventory-button" style="display:inline-flex;align-items:center;cursor:pointer">
              Pilih file Python (.py)
              <input
                id="qrg-script-file"
                type="file"
                accept=".py,text/x-python"
                style="display:none"
              >
            </label>

            <button
              class="inventory-button"
              type="button"
              data-qrg-action="upload-script"
              ${!state.bridgeConnected || state.busy ? "disabled" : ""}
            >
              Verifikasi & Muat Skrip
            </button>

            <button
              class="inventory-button"
              type="button"
              data-qrg-action="choose-folder"
              ${!state.bridgeConnected || state.busy ? "disabled" : ""}
            >
              Pilih Folder PDF
            </button>
          </div>

          <div id="qrg-script-status" style="margin-top:10px;color:var(--text-muted);font-size:11px">
            ${state.scriptUploaded
              ? `Skrip terverifikasi · SHA-256: ${escapeHTML(state.scriptHash)}`
              : "Skrip Python belum dimuat."}
          </div>

          <div id="qrg-folder-status" style="margin-top:6px;color:var(--text-muted);font-size:11px;overflow-wrap:anywhere">
            ${state.outputFolder
              ? `Folder tujuan: ${escapeHTML(state.outputFolder)}`
              : "Folder penyimpanan belum dipilih."}
          </div>
        </div>

        <div class="glass-card" style="padding:16px">
          <div class="section-heading">
            <div>
              <h3>Data Perangkat dari TechOps</h3>
              <p>Semua komputer dan printer ditampilkan, termasuk perangkat berstatus Arsip. Tidak ada yang dipilih otomatis.</p>
            </div>
          </div>

          <div id="qrg-data-status" class="inventory-summary" style="margin-top:10px">
            ${state.loaded ? "Data berhasil dimuat." : "Data belum dimuat."}
          </div>
        </div>

        <section class="glass-card" style="padding:16px;min-width:0">
          <div class="inventory-heading">
            <div>
              <h3>QR Komputer</h3>
              <p>Baris pertama QR: serial. Baris kedua stiker: nama komputer.</p>
            </div>

            <div style="display:flex;gap:7px;flex-wrap:wrap">
              <button class="inventory-button" type="button"
                data-qrg-action="select-all" data-type="computers">
                Pilih Semua
              </button>
              <button class="inventory-button" type="button"
                data-qrg-action="clear" data-type="computers">
                Hapus Pilihan
              </button>
            </div>
          </div>

          <div class="inventory-toolbar" style="margin-top:12px">
            <input
              id="qrg-computers-search"
              class="inventory-search"
              data-qrg-search="computers"
              type="search"
              placeholder="Cari serial atau nama komputer..."
              autocomplete="off"
            >
          </div>

          <div id="qrg-computers-summary" class="inventory-summary" style="margin:10px 0">
            Belum ada data.
          </div>

          <div id="qrg-computers-list"
            style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:9px">
            <div class="empty-state">Muat data TechOps untuk menampilkan komputer.</div>
          </div>
        </section>

        <section class="glass-card" style="padding:16px;min-width:0">
          <div class="inventory-heading">
            <div>
              <h3>QR Printer</h3>
              <p>Baris pertama QR: serial. Baris kedua stiker: unit printer.</p>
            </div>

            <div style="display:flex;gap:7px;flex-wrap:wrap">
              <button class="inventory-button" type="button"
                data-qrg-action="select-all" data-type="printers">
                Pilih Semua
              </button>
              <button class="inventory-button" type="button"
                data-qrg-action="clear" data-type="printers">
                Hapus Pilihan
              </button>
            </div>
          </div>

          <div class="inventory-toolbar" style="margin-top:12px">
            <input
              id="qrg-printers-search"
              class="inventory-search"
              data-qrg-search="printers"
              type="search"
              placeholder="Cari serial atau unit printer..."
              autocomplete="off"
            >
          </div>

          <div id="qrg-printers-summary" class="inventory-summary" style="margin:10px 0">
            Belum ada data.
          </div>

          <div id="qrg-printers-list"
            style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:9px">
            <div class="empty-state">Muat data TechOps untuk menampilkan printer.</div>
          </div>
        </section>

        <div class="glass-card" style="padding:16px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <div>
              <h3>Hasil Pembuatan PDF</h3>
              <p>Jumlah perangkat dipilih: <strong id="qrg-selected-total">0</strong></p>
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
          </div>

          <div id="qrg-result" class="empty-state" style="margin-top:14px">
            Belum ada PDF yang dibuat.
          </div>

          <div style="display:flex;gap:9px;flex-wrap:wrap;margin-top:12px">
            <button
              class="inventory-button"
              type="button"
              data-qrg-action="open-folder"
              ${!state.bridgeConnected || !state.outputFolder ? "disabled" : ""}
            >
              Buka Folder Hasil
            </button>
          </div>
        </div>

      </div>
    `;

    drawLists();
  }

  async function loadInventory() {
    if (!isAdmin()) {
      showMessage("qrg-data-status", "Fitur ini hanya dapat digunakan Admin.", true);
      return;
    }

    if (state.loading) return;

    state.loading = true;
    state.selected.computers.clear();
    state.selected.printers.clear();

    const status = $("#qrg-data-status", state.root);
    if (status) status.textContent = "Memuat seluruh data komputer dan printer dari TechOps...";

    const reloadButton = $('[data-qrg-action="reload-data"]', state.root);
    if (reloadButton) reloadButton.disabled = true;

    try {
      const valid = await window.TechOpsAPI.validateSession();
      if (valid !== true) {
        throw new Error("Sesi Admin tidak dapat divalidasi. Silakan login ulang.");
      }

      const [computerData, printerData] = await Promise.all([
        window.TechOpsAPI.get("computers.list", {
          includeArchived: true
        }),
        window.TechOpsAPI.get("printers.list", {
          includeArchived: true
        })
      ]);

      const rawComputers = normalizeRows(computerData);
      const rawPrinters = normalizeRows(printerData);

      const mapped = buildDeviceRows(rawComputers, rawPrinters);

      state.computers = mapped.computers;
      state.printers = mapped.printers;
      state.loaded = true;

      const invalidCount =
        state.computers.filter(row => row.problem).length +
        state.printers.filter(row => row.problem).length;

      if (status) {
        status.textContent =
          `Data berhasil dimuat: ${countLabel(state.computers.length)} komputer dan ` +
          `${countLabel(state.printers.length)} printer. ` +
          `${countLabel(invalidCount)} data perlu diperiksa dan tidak dapat dipilih.`;
      }

      drawLists();

    } catch (error) {
      state.loaded = false;
      if (status) {
        status.textContent = error.message || "Gagal memuat data perangkat.";
      }
      console.error("QR Generator load data:", error);

    } finally {
      state.loading = false;
      if (reloadButton) reloadButton.disabled = false;
    }
  }

  function showMessage(id, message, isError = false) {
    const target = $(`#${id}`, state.root);
    if (!target) return;

    target.textContent = message;
    target.style.color = isError ? "#ff9292" : "var(--text-muted)";
  }

  async function bridgeRequest(path, payload = {}) {
    if (!state.bridgeToken) {
      throw new Error("Masukkan token lokal dari jendela QR Bridge.");
    }

    const response = await fetch(`${BRIDGE_URL}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-TechOps-Token": state.bridgeToken
      },
      body: JSON.stringify(payload),
      cache: "no-store"
    });

    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("Respons QR Bridge tidak dapat dibaca.");
    }

    if (!response.ok || result.success === false) {
      throw new Error(result.message || `QR Bridge merespons ${response.status}.`);
    }

    return result;
  }

  async function connectBridge() {
    const tokenInput = $("#qrg-token", state.root);
    const status = $("#qrg-bridge-status", state.root);

    state.bridgeToken = tokenInput?.value.trim() || "";
    state.bridgeConnected = false;

    if (!state.bridgeToken) {
      throw new Error("Tempel token lokal yang tampil di jendela QR Bridge.");
    }

    if (status) status.textContent = "Memeriksa koneksi QR Bridge lokal...";

    const healthResponse = await fetch(`${BRIDGE_URL}/health`, {
      method: "GET",
      cache: "no-store"
    });

    if (!healthResponse.ok) {
      throw new Error("QR Bridge lokal tidak merespons.");
    }

    const health = await healthResponse.json();
    if (!health.success) {
      throw new Error("Layanan QR Bridge belum siap.");
    }

    const result = await bridgeRequest("/status");
    state.bridgeConnected = true;
    state.scriptUploaded = result.scriptUploaded === true;
    state.outputFolder = result.folder || "";

    if (status) status.textContent = "Terhubung ke QR Bridge lokal.";
    updateBridgeControls();
    updateGenerateButton();
  }

  function updateBridgeControls() {
    const status = $("#qrg-bridge-status", state.root);
    const scriptStatus = $("#qrg-script-status", state.root);
    const folderStatus = $("#qrg-folder-status", state.root);

    if (status) {
      status.textContent = state.bridgeConnected
        ? "Terhubung ke QR Bridge lokal."
        : "Belum terhubung.";
    }

    if (scriptStatus) {
      scriptStatus.textContent = state.scriptUploaded
        ? `Skrip terverifikasi · SHA-256: ${state.scriptHash || "valid"}`
        : "Skrip Python belum dimuat.";
    }

    if (folderStatus) {
      folderStatus.textContent = state.outputFolder
        ? `Folder tujuan: ${state.outputFolder}`
        : "Folder penyimpanan belum dipilih.";
    }

    const upload = $('[data-qrg-action="upload-script"]', state.root);
    const choose = $('[data-qrg-action="choose-folder"]', state.root);
    const open = $('[data-qrg-action="open-folder"]', state.root);

    if (upload) upload.disabled = !state.bridgeConnected || state.busy;
    if (choose) choose.disabled = !state.bridgeConnected || state.busy;
    if (open) open.disabled = !state.bridgeConnected || !state.outputFolder || state.busy;

    updateGenerateButton();
  }
  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunkSize = 0x8000;

    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }

    return btoa(binary);
  }

  async function uploadScript() {
    if (!state.bridgeConnected) {
      throw new Error("Hubungkan QR Bridge terlebih dahulu.");
    }

    const input = $("#qrg-script-file", state.root);
    const file = input?.files?.[0];

    if (!file) {
      throw new Error("Pilih file qr.py terlebih dahulu.");
    }

    if (!file.name.toLowerCase().endsWith(".py")) {
      throw new Error("File harus berekstensi .py.");
    }

    if (file.size > 1024 * 1024) {
      throw new Error("Ukuran skrip maksimal 1 MB.");
    }

    const encoded = arrayBufferToBase64(await file.arrayBuffer());

    const result = await bridgeRequest("/upload-script", {
      filename: file.name,
      contentBase64: encoded
    });

    state.scriptUploaded = true;
    state.scriptHash = result.sha256 || "";
    updateBridgeControls();

    return result.message || "Skrip berhasil diverifikasi.";
  }

  async function chooseFolder() {
    const result = await bridgeRequest("/choose-folder");

    if (result.cancelled) {
      return "Pemilihan folder dibatalkan.";
    }

    state.outputFolder = result.folder || "";
    updateBridgeControls();

    return state.outputFolder
      ? `Folder tujuan: ${state.outputFolder}`
      : "Folder belum dipilih.";
  }

  async function createIconPNG(symbolId) {
    const response = await fetch("./icons/ui.svg", {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("File ikon TechOps tidak dapat dimuat.");
    }

    const spriteText = await response.text();
    const parsed = new DOMParser().parseFromString(
      spriteText,
      "image/svg+xml"
    );

    const symbol = parsed.querySelector(`symbol#${symbolId}`);
    if (!symbol) {
      throw new Error(`Ikon ${symbolId} tidak ditemukan pada ikon TechOps.`);
    }

    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg"
        width="256" height="256" viewBox="0 0 24 24"
        fill="none" stroke="#111827" stroke-width="1.8"
        stroke-linecap="round" stroke-linejoin="round">
        ${symbol.innerHTML}
      </svg>
    `;

    const blob = new Blob([svg], {
      type: "image/svg+xml;charset=utf-8"
    });

    const objectUrl = URL.createObjectURL(blob);

    try {
      const image = new Image();

      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error(`Ikon ${symbolId} gagal dirender.`));
        image.src = objectUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;

      const context = canvas.getContext("2d");
      context.clearRect(0, 0, 256, 256);
      context.drawImage(image, 0, 0, 256, 256);

      return canvas.toDataURL("image/png").split(",")[1];

    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function generatePDF() {
    if (!isAdmin()) {
      throw new Error("Sesi Admin tidak aktif. Login kembali.");
    }

    if (!state.loaded) {
      throw new Error("Muat data TechOps terlebih dahulu.");
    }

    if (!state.bridgeConnected || !state.scriptUploaded || !state.outputFolder) {
      throw new Error("Pastikan QR Bridge, skrip Python, dan folder tujuan sudah siap.");
    }

    const computers = selectedRows("computers");
    const printers = selectedRows("printers");

    if (!computers.length && !printers.length) {
      throw new Error("Centang minimal satu komputer atau printer.");
    }

    const status = $("#qrg-result", state.root);
    if (status) status.textContent = "Menyiapkan ikon dan membuat PDF...";

    const icons = {};

    if (computers.length) {
      icons.computer = await createIconPNG("monitor");
    }

    if (printers.length) {
      icons.printer = await createIconPNG("printer");
    }

    const result = await bridgeRequest("/generate", {
      computers,
      printers,
      icons
    });

    const fileRows = (result.files || []).map(file => `
      <div class="maintenance-detail-field" style="align-items:flex-start;margin-top:9px">
        <span style="display:block;min-width:0;flex:1">
          <strong>${escapeHTML(file.name)}</strong>
          <span style="display:block;margin-top:5px;color:var(--text-secondary);font-size:11px">
            ${countLabel(file.count)} stiker
          </span>
          <span style="display:block;margin-top:4px;color:var(--text-muted);font-size:10px;overflow-wrap:anywhere">
            ${escapeHTML(file.path)}
          </span>
        </span>
        <span class="inventory-status active">Berhasil</span>
      </div>
    `).join("");

    if (status) {
      status.className = "";
      status.innerHTML = `
        <div style="color:#8fe0b5;font-size:12px;font-weight:700">
          PDF berhasil dibuat.
        </div>
        ${fileRows}
      `;
    }

    return result;
  }

  function setBusy(value) {
    state.busy = value;

    const actions = state.root.querySelectorAll("[data-qrg-action]");
    actions.forEach(button => {
      button.disabled = !!value;
    });

    const reload = $('[data-qrg-action="reload-data"]', state.root);
    if (reload) {
      reload.disabled = !!value || state.loading || !isAdmin();
    }

    updateBridgeControls();
    updateSummary("computers");
    updateSummary("printers");
    updateGenerateButton();
  }

  async function runAction(action, type) {
    if (state.busy) return;

    try {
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

      setBusy(true);

      if (action === "connect-bridge") {
        await connectBridge();
      } else if (action === "upload-script") {
        const message = await uploadScript();
        showMessage("qrg-script-status", message);
      } else if (action === "choose-folder") {
        const message = await chooseFolder();
        showMessage("qrg-folder-status", message);
      } else if (action === "generate") {
        await generatePDF();
      } else if (action === "open-folder") {
        await bridgeRequest("/open-folder");
      }

    } catch (error) {
      console.error("QR Generator:", error);

      if (action === "connect-bridge") {
        state.bridgeConnected = false;
        state.scriptUploaded = false;
        state.scriptHash = "";
        state.outputFolder = "";
        updateBridgeControls();
      }

      const result = $("#qrg-result", state.root);

      if (result && action === "generate") {
        result.textContent = error.message || "Gagal membuat PDF.";
        result.style.color = "#ff9292";
      } else {
        const targetId = action === "connect-bridge"
          ? "qrg-bridge-status"
          : action === "upload-script"
            ? "qrg-script-status"
            : action === "choose-folder"
              ? "qrg-folder-status"
              : "qrg-data-status";

        showMessage(targetId, error.message || "Proses gagal.", true);
      }

    } finally {
      setBusy(false);
    }
  }

  function bindEvents() {
    state.root.addEventListener("click", event => {
      const button = event.target.closest("[data-qrg-action]");
      if (!button || button.disabled) return;

      event.preventDefault();

      runAction(
        button.dataset.qrgAction,
        button.dataset.type || ""
      );
    });

    state.root.addEventListener("input", event => {
      const input = event.target.closest("[data-qrg-search]");
      if (!input) return;

      const type = input.dataset.qrgSearch;
      state.query[type] = input.value;
      renderDeviceList(type);
    });

    state.root.addEventListener("change", event => {
      const checkbox = event.target.closest("[data-qrg-check]");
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
  }

  function initialize() {
    state.root = $("#qrGeneratorRoot");
    if (!state.root) return;

    renderPage();
    bindEvents();

    document.addEventListener("techops:pagechange", event => {
      if (event.detail?.page === "qr-generator" && isAdmin()) {
        if (!state.loaded) loadInventory();
      }
    });

    document.addEventListener("techops:authchange", event => {
      if (!event.detail?.authenticated) {
        state.computers = [];
        state.printers = [];
        state.selected.computers.clear();
        state.selected.printers.clear();
        state.loaded = false;
        state.bridgeToken = "";
        state.bridgeConnected = false;
        state.scriptUploaded = false;
        state.scriptHash = "";
        state.outputFolder = "";

        if (window.TechOps?.getActivePage?.() === "qr-generator") {
          renderPage();
        }
      }
    });

    if (window.TechOps?.getActivePage?.() === "qr-generator" && isAdmin()) {
      loadInventory();
    }
  }

  document.addEventListener("DOMContentLoaded", initialize);

})();
