
(function () {
  "use strict";

  const STATUS = {
    suitable: "Layak",
    attention: "Perlu Diperhatikan",
    replacement: "Perlu Diganti"
  };

  const STATUS_ORDER = [
    "suitable",
    "attention",
    "replacement"
  ];

  const PAGE_SIZE = 5;

  const state = {
    type: "computers",
    category: "attention",
    rows: [],
    page: 1,
    busy: false
  };

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const standard = () =>
    window.TechOpsEvalStandard;

  function escapeHTML(value) {
    return String(value ?? "-").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function normalizeRows(value) {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.data)) return value.data;
    if (Array.isArray(value?.items)) return value.items;
    return [];
  }

  function apiMethod() {
    const api = window.TechOpsAPI;

    if (!api) {
      throw new Error("TechOpsAPI belum tersedia.");
    }

    const admin =
      typeof api.isAuthenticated === "function" &&
      api.isAuthenticated();

    const method = admin
      ? api.get
      : api.getPublic;

    if (typeof method !== "function") {
      throw new Error(
        "API pembacaan data tidak tersedia."
      );
    }

    return method.bind(api);
  }

  async function fetchData(type) {
    const get = apiMethod();

    const devices = await get(
      type === "computers"
        ? "computers.list"
        : "printers.list",
      { includeArchived: false }
    );

    let maintenance = null;

    if (type === "printers") {
      try {
        maintenance = normalizeRows(
          await get("maintenance.list")
        );

      } catch (error) {
        console.warn(
          "Riwayat Maintenance tidak tersedia untuk evaluasi printer:",
          error
        );
      }
    }

    const rows = normalizeRows(devices).filter(row =>
      String(row.status || "Aktif")
        .trim()
        .toLowerCase() !== "arsip"
    );

    return {
      rows,
      maintenance
    };
  }

  // =====================================================
  // USIA DAN TANGGAL
  // =====================================================

  function ageFromYear(value) {
    const year = Number(
      String(value ?? "").trim()
    );

    const currentYear =
      new Date().getFullYear();

    return Number.isInteger(year) &&
      year >= 1900 &&
      year <= currentYear
        ? currentYear - year
        : null;
  }

  function parseDate(value) {
    if (!value) return null;

    const text = String(value).trim();

    let match = text.match(
      /^(\d{4})-(\d{1,2})-(\d{1,2})/
    );

    let year;
    let month;
    let day;

    if (match) {
      year = Number(match[1]);
      month = Number(match[2]);
      day = Number(match[3]);

    } else {
      match = text.match(
        /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/
      );

      if (!match) return null;

      day = Number(match[1]);
      month = Number(match[2]);
      year = Number(match[3]);
    }

    const date = new Date(
      year,
      month - 1,
      day
    );

    return date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day
        ? date
        : null;
  }

  function ageFromDate(value) {
    const date = parseDate(value);
    const today = new Date();

    if (!date || date > today) {
      return null;
    }

    let age =
      today.getFullYear() -
      date.getFullYear();

    const anniversary = new Date(
      today.getFullYear(),
      date.getMonth(),
      date.getDate()
    );

    if (today < anniversary) {
      age--;
    }

    return age >= 0 ? age : null;
  }

  // =====================================================
  // MEMBACA SPESIFIKASI
  // =====================================================

  function getCpuClass(value) {
    const text = String(value ?? "").toUpperCase();

    let match = text.match(
      /\bCORE\s*I([3579])\b|\bI([3579])[-\s]?\d{4,5}\b/
    );

    if (match) {
      return Number(match[1] || match[2]);
    }

    match = text.match(
      /\bRYZEN\s*([3579])\b/
    );

    return match
      ? Number(match[1])
      : null;
  }

  function getRam(value) {
    const text = String(value ?? "").toUpperCase();

    const typeMatch = text.match(
      /\bDDR\s*([345])\b/
    );

    const capacityMatch = text.match(
      /(\d+(?:[.,]\d+)?)\s*GB\b/
    );

    return {
      type: typeMatch
        ? `DDR${typeMatch[1]}`
        : null,

      capacity: capacityMatch
        ? Number(
            capacityMatch[1].replace(",", ".")
          )
        : null
    };
  }

  // =====================================================
  // HASIL PARAMETER
  // =====================================================

  function param(name, value, status, reason) {
    return {
      name,
      value: value ?? "Tidak tercatat",
      status,
      label: STATUS[status],
      reason: reason || ""
    };
  }

  function evaluateAge(age, rules, name) {
    if (age === null) {
      return param(
        name,
        "Tidak diketahui",
        "attention",
        "Data usia tidak tersedia atau tidak valid."
      );
    }

    if (age <= rules.suitableMax) {
      return param(
        name,
        `${age} tahun`,
        "suitable"
      );
    }

    if (age <= rules.attentionMax) {
      return param(
        name,
        `${age} tahun`,
        "attention",
        `Usia perangkat ${age} tahun melewati batas Layak.`
      );
    }

    return param(
      name,
      `${age} tahun`,
      "replacement",
      `Usia perangkat ${age} tahun melewati batas Perlu Diperhatikan.`
    );
  }

  function weightedResult(parameters, weights) {
    const totals = {
      suitable: 0,
      attention: 0,
      replacement: 0
    };

    parameters.forEach(item => {
      totals[item.status] +=
        Number(weights[item.key] ?? 1);
    });

    const max = Math.max(
      ...Object.values(totals)
    );

    // Jika seri, pilih kategori yang lebih buruk.
    const status = STATUS_ORDER
      .slice()
      .reverse()
      .find(key => totals[key] === max);

    return {
      status,
      totals
    };
  }

  // =====================================================
  // EVALUASI KOMPUTER
  // =====================================================

  function evaluateComputer(row, cfg) {
    const age = ageFromYear(row.tahun);
    const cpuClass = getCpuClass(row.cpu);
    const ram = getRam(row.ram);

    const parameters = [];

    parameters.push({
      key: "age",
      ...evaluateAge(
        age,
        cfg.age,
        "Usia perangkat"
      )
    });

    let cpuStatus = "attention";
    let cpuReason =
      "Kelas prosesor belum dapat dikenali.";

    if (cpuClass !== null) {
      cpuStatus =
        cpuClass === cfg.cpu.entryClass
          ? "attention"
          : cpuClass >= cfg.cpu.suitableMinClass
            ? "suitable"
            : "attention";

      cpuReason =
        cpuStatus === "attention"
          ? `Kelas prosesor ${row.cpu || "tidak diketahui"} perlu diperhatikan.`
          : "Kelas prosesor memenuhi standar Layak.";

    } else if (row.cpu) {
      cpuReason =
        `Data prosesor "${row.cpu}" belum dapat dikenali.`;

    } else {
      cpuReason =
        "Data prosesor belum tercatat.";
    }

    parameters.push({
      key: "cpu",
      ...param(
        "Kelas CPU",
        row.cpu || "Tidak tercatat",
        cpuStatus,
        cpuReason
      )
    });

    const core = Number(row.core);

    const coreStatus =
      !Number.isFinite(core) ||
      row.core === "" ||
      row.core == null
        ? "attention"
        : core <= cfg.core.replaceMax
          ? "replacement"
          : core <= cfg.core.attentionMax
            ? "attention"
            : "suitable";

    parameters.push({
      key: "core",
      ...param(
        "Core",
        row.core,
        coreStatus,
        coreStatus === "suitable"
          ? "Jumlah core memenuhi standar Layak."
          : coreStatus === "attention"
            ? "Jumlah core perlu diperhatikan atau datanya belum tersedia."
            : "Jumlah core berada pada batas Perlu Diganti."
      )
    });

    const thread = Number(row.thread);

    const threadStatus =
      !Number.isFinite(thread) ||
      row.thread === "" ||
      row.thread == null
        ? "attention"
        : thread <= cfg.thread.replaceMax
          ? "replacement"
          : thread <= cfg.thread.attentionMax
            ? "attention"
            : "suitable";

    parameters.push({
      key: "thread",
      ...param(
        "Thread",
        row.thread,
        threadStatus,
        threadStatus === "suitable"
          ? "Jumlah thread memenuhi standar Layak."
          : threadStatus === "attention"
            ? "Jumlah thread perlu diperhatikan atau datanya belum tersedia."
            : "Jumlah thread berada pada batas Perlu Diganti."
      )
    });

    let ramStatus = "attention";
    let ramReason =
      "Jenis atau kapasitas RAM belum dapat dipastikan.";

    if (
      ram.capacity !== null &&
      ram.capacity < cfg.ram.replaceBelowGb
    ) {
      ramStatus = "replacement";
      ramReason =
        `Kapasitas RAM ${ram.capacity} GB di bawah batas minimum.`;

    } else if (ram.type === "DDR3") {
      ramStatus = "replacement";
      ramReason = "RAM menggunakan DDR3.";

    } else if (
      ram.type === "DDR4" &&
      ram.capacity !== null
    ) {
      ramStatus =
        ram.capacity <= cfg.ram.ddr4AttentionMaxGb
          ? "attention"
          : "suitable";

      ramReason =
        ramStatus === "attention"
          ? `RAM DDR4 ${ram.capacity} GB perlu diperhatikan.`
          : "Kapasitas RAM DDR4 memenuhi standar Layak.";

    } else if (
      ram.type === "DDR5" &&
      ram.capacity !== null
    ) {
      ramStatus =
        ram.capacity <= cfg.ram.ddr5AttentionMaxGb
          ? "attention"
          : "suitable";

      ramReason =
        ramStatus === "attention"
          ? `RAM DDR5 ${ram.capacity} GB perlu diperhatikan.`
          : "Kapasitas RAM DDR5 memenuhi standar Layak.";

    } else if (ram.capacity !== null) {
      ramStatus = cfg.ram.unknownTypeStatus;
      ramReason =
        "Jenis DDR belum dapat dikenali.";
    }

    parameters.push({
      key: "ram",
      ...param(
        "RAM",
        row.ram,
        ramStatus,
        ramReason
      )
    });

    const storageText =
      String(row.storage || "").toLowerCase();

    let storageStatus = cfg.storage.unknown;
    let storageReason =
      "Jenis storage belum tercatat atau belum dikenali.";

    if (/\bnvme\b/.test(storageText)) {
      storageStatus = cfg.storage.nvme;
      storageReason = "Perangkat menggunakan NVMe.";

    } else if (/\bssd\b/.test(storageText)) {
      storageStatus = cfg.storage.ssd;
      storageReason = "Perangkat menggunakan SSD.";

    } else if (/\bhdd\b/.test(storageText)) {
      storageStatus = cfg.storage.hdd;
      storageReason =
        "Storage yang tercatat hanya HDD.";
    }

    parameters.push({
      key: "storage",
      ...param(
        "Storage",
        row.storage,
        storageStatus,
        storageReason
      )
    });

    // Aturan khusus platform tidak layak di-upgrade.
    const special = cfg.specialRule;

    const specialMatched =
  special.enabled &&
  age !== null &&
  age >= special.minAge &&
  cpuClass === special.cpuClass &&
  row.core !== "" &&
  row.core != null &&
  Number.isFinite(Number(row.core)) &&
  Number(row.core) <= special.maxCore &&
  ram.type === special.ramType;

    const result = weightedResult(
      parameters,
      cfg.weights
    );

    return {
      status: specialMatched
        ? special.outcome
        : result.status,

      parameters,

      specialReason: specialMatched
        ? special.reason
        : "",

      totals: result.totals
    };
  }

  // =====================================================
  // EVALUASI PRINTER
  // =====================================================

  function countRepairs(row, maintenance) {
    const serial = String(
      row.serial ?? ""
    ).trim().toUpperCase();

    if (
      !serial ||
      !Array.isArray(maintenance)
    ) {
      return null;
    }

    return maintenance.filter(item => {
      const itemSerial = String(
        item.serial ?? ""
      ).trim().toUpperCase();

      const asset = String(
        item.jenis_aset ?? ""
      ).trim().toLowerCase();

      const activity = String(
        item.jenis_kegiatan ??
        item.kegiatan ??
        ""
      ).trim().toLowerCase();

      const isPrinter = [
        "printer",
        "printers"
      ].includes(asset);

      return itemSerial === serial &&
        isPrinter &&
        activity === "perbaikan";
    }).length;
  }

  function evaluatePrinter(row, maintenance, cfg) {
    const age = ageFromDate(row.ftp);
    const repairs = countRepairs(
      row,
      maintenance
    );

    const parameters = [];

    parameters.push({
      key: "age",
      ...evaluateAge(
        age,
        cfg.age,
        "Usia printer"
      )
    });

    let repairStatus = "attention";
    let repairReason =
      "Riwayat perbaikan belum dapat dihitung.";

    if (repairs !== null) {
      repairStatus =
        repairs <= cfg.repairs.suitableMax
          ? "suitable"
          : repairs <= cfg.repairs.attentionMax
            ? "attention"
            : "replacement";

      repairReason =
        repairs <= cfg.repairs.suitableMax
          ? `${repairs} kali perbaikan; masih dalam batas Layak.`
          : `${repairs} kali perbaikan; masuk kategori ${STATUS[repairStatus]}.`;
    }

    parameters.push({
      key: "repairs",
      ...param(
        "Riwayat perbaikan",
        repairs === null
          ? "Tidak diketahui"
          : `${repairs} kali`,
        repairStatus,
        repairReason
      )
    });

    const result = weightedResult(
      parameters,
      cfg.weights
    );

    return {
      status: result.status,
      parameters,
      specialReason: "",
      totals: result.totals
    };
  }

  // =====================================================
  // PROSES SEMUA PERANGKAT
  // =====================================================

  function evaluateRows(type, rows, maintenance) {
    const cfg = standard();

    if (
      !cfg ||
      !cfg.computer ||
      !cfg.printer
    ) {
      throw new Error(
        "File standar evaluasi belum termuat."
      );
    }

    return rows.map(row => ({
      row,

      evaluation: type === "computers"
        ? evaluateComputer(row, cfg.computer)
        : evaluatePrinter(
            row,
            maintenance,
            cfg.printer
          )
    }));
  }

  function deviceName(item) {
    const row = item.row;

    return state.type === "computers"
      ? (
          row.komputer ||
          row.serial ||
          "Komputer tanpa nama"
        )
      : (
          [row.merek, row.model]
            .filter(Boolean)
            .join(" ") ||
          row.serial ||
          "Printer tanpa nama"
        );
  }

  // =====================================================
  // MODAL EVALUASI
  // =====================================================

  function openModal() {
    closeModal();

    const overlay = document.createElement("div");

    overlay.className =
      "inventory-modal-overlay";

    overlay.id = "techopsEvalModal";

    overlay.innerHTML = `
      <section
        class="inventory-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="evalModalTitle">

        <button
          class="modal-close"
          type="button"
          data-eval-close
          aria-label="Tutup">
          ${window.TechOpsIcons.render("circle-x")}
        </button>

        <h3 id="evalModalTitle">
          Evaluasi ${
            state.type === "computers"
              ? "Komputer"
              : "Printer"
          }
        </h3>

        <div
          class="inventory-summary"
          id="evalCategorySummary">
        </div>

        <div id="evalListArea">
          <p>Memuat hasil evaluasi...</p>
        </div>

      </section>
    `;

    document.body.appendChild(overlay);

    overlay.addEventListener("click", event => {
      if (event.target === overlay) {
        closeModal();
      }
    });

    renderCategories();
  }

  function closeModal() {
    $("#techopsEvalModal")?.remove();
  }

  // =====================================================
  // KATEGORI DAN JUMLAH PERANGKAT
  // =====================================================

  function renderCategories() {
    const counts = {
      suitable: 0,
      attention: 0,
      replacement: 0
    };

    state.rows.forEach(item => {
      counts[item.evaluation.status]++;
    });

    const target = $("#evalCategorySummary");

    if (!target) return;

    target.innerHTML = STATUS_ORDER.map(key => `
      <button
        type="button"
        class="inventory-button ${
          state.category === key
            ? "inventory-primary"
            : ""
        }"
        data-eval-category="${key}">

        ${escapeHTML(STATUS[key])}:
        <strong>${counts[key]}</strong>

      </button>
    `).join("");

    renderList();
  }

  // =====================================================
  // DAFTAR HASIL DAN PAGINATION
  // =====================================================

  function renderList() {
    const target = $("#evalListArea");

    if (!target) return;

    const filtered = state.rows
      .filter(item =>
        item.evaluation.status === state.category
      )
      .sort((a, b) => {
        const unit = String(
          a.row.unit || ""
        ).localeCompare(
          String(b.row.unit || ""),
          "id",
          { sensitivity: "base" }
        );

        if (unit) return unit;

        return String(
          state.type === "computers"
            ? a.row.komputer || ""
            : a.row.serial || ""
        ).localeCompare(
          String(
            state.type === "computers"
              ? b.row.komputer || ""
              : b.row.serial || ""
          ),
          "id",
          {
            numeric: true,
            sensitivity: "base"
          }
        );
      });

    const pages = Math.max(
      1,
      Math.ceil(filtered.length / PAGE_SIZE)
    );

    state.page = Math.min(
      state.page,
      pages
    );

    const start =
      (state.page - 1) * PAGE_SIZE;

    const pageRows = filtered.slice(
      start,
      start + PAGE_SIZE
    );

    const cards = pageRows.map(item => {
      const row = item.row;
      const resultIndex = state.rows.indexOf(item);

      const identity =
        state.type === "computers"
          ? `
            <strong>
              ${escapeHTML(row.komputer || "-")}
            </strong>
            <small>
              Pengguna:
              ${escapeHTML(row.pengguna || "-")}
            </small>
          `
          : `
            <strong>
              ${escapeHTML(row.serial || "-")}
            </strong>
            <small>
              ${escapeHTML(
                [
                  row.unit,
                  row.merek,
                  row.model
                ].filter(Boolean).join(" · ") || "-"
              )}
            </small>
          `;

      return `
        <article class="glass-card">

          ${identity}

          <p>
            <strong>
              ${escapeHTML(
                STATUS[item.evaluation.status]
              )}
            </strong>
          </p>

          <button
            type="button"
            class="inventory-button"
            data-eval-detail="${resultIndex}">

            ${window.TechOpsIcons.render("detail")}
            Detail

          </button>

        </article>
      `;
    }).join("");

    target.innerHTML = `
      ${
        cards ||
        '<p class="empty-state">Tidak ada perangkat pada kategori ini.</p>'
      }

      <div class="inventory-footer">

        <span>
          Halaman ${state.page} dari ${pages}
          · ${filtered.length} perangkat
        </span>

        <div class="inventory-pagination">

          <button
            type="button"
            class="inventory-button"
            data-eval-prev
            ${state.page <= 1 ? "disabled" : ""}>
            ${window.TechOpsIcons.render("back")}
          </button>

          <button
            type="button"
            class="inventory-button"
            data-eval-next
            ${state.page >= pages ? "disabled" : ""}>
            ${window.TechOpsIcons.render("next")}
          </button>

        </div>
      </div>
    `;
  }

  // =====================================================
  // DETAIL HASIL EVALUASI
  // =====================================================

  function showDetail(index) {
    const item = state.rows[Number(index)];

    if (!item) return;

    const result = item.evaluation;

    const html = `
      <div class="eval-detail">

        <p>
          <strong>
            ${escapeHTML(deviceName(item))}
          </strong>
        </p>

        <p>
          Hasil akhir:
          <strong>
            ${escapeHTML(STATUS[result.status])}
          </strong>
        </p>

        ${
          result.specialReason
            ? `<p>${escapeHTML(result.specialReason)}</p>`
            : ""
        }

        <div class="inventory-table-wrap">

          <table class="inventory-table">

            <thead>
              <tr>
                <th>Parameter</th>
                <th>Data perangkat</th>
                <th>Hasil</th>
                <th>Alasan</th>
              </tr>
            </thead>

            <tbody>
              ${result.parameters.map(p => `
                <tr>
                  <td>${escapeHTML(p.name)}</td>
                  <td>${escapeHTML(p.value)}</td>
                  <td>${escapeHTML(p.label)}</td>
                  <td>
                    ${escapeHTML(
                      p.reason || "Memenuhi standar."
                    )}
                  </td>
                </tr>
              `).join("")}
            </tbody>

          </table>

        </div>

        <button
          type="button"
          class="inventory-button"
          data-eval-back>
          ${window.TechOpsIcons.render("back")}
          Kembali
        </button>

      </div>
    `;

    const area = $("#evalListArea");

    if (area) {
      area.innerHTML = html;
    }
  }

  // =====================================================
  // MULAI EVALUASI
  // =====================================================

  async function start(type) {
    if (state.busy) return;

    if (!standard()) {
      alert("Standar evaluasi belum dimuat.");
      return;
    }

    state.busy = true;
    state.type = type;
    state.category = "attention";
    state.page = 1;
    state.rows = [];

    openModal();

    try {
      const data = await fetchData(type);

      state.rows = evaluateRows(
        type,
        data.rows,
        data.maintenance
      );

      renderCategories();

    } catch (error) {
      const area = $("#evalListArea");

      if (area) {
        area.innerHTML = `
          <p role="alert">
            ${escapeHTML(
              error.message ||
              "Gagal mengambil data evaluasi."
            )}
          </p>
        `;
      }

      console.error(
        "Evaluasi perangkat gagal:",
        error
      );

    } finally {
      state.busy = false;
    }
  }

  // =====================================================
  // EVENT KLIK
  // =====================================================

  document.addEventListener("click", event => {
    const button = event.target.closest("button");

    if (!button) return;

    if (button.dataset.evaluateType) {
      start(button.dataset.evaluateType);
      return;
    }

    if (button.hasAttribute("data-eval-close")) {
      closeModal();
      return;
    }

    if (button.dataset.evalCategory) {
      state.category = button.dataset.evalCategory;
      state.page = 1;
      renderCategories();
      return;
    }

    if (button.hasAttribute("data-eval-prev")) {
      state.page = Math.max(
        1,
        state.page - 1
      );

      renderList();
      return;
    }

    if (button.hasAttribute("data-eval-next")) {
      state.page++;
      renderList();
      return;
    }

    if (button.dataset.evalDetail !== undefined) {
      showDetail(button.dataset.evalDetail);
      return;
    }

    if (button.hasAttribute("data-eval-back")) {
      renderList();
    }
  });

  // Akses untuk pemeriksaan dan pengujian.
  window.TechOpsEvaluation = {
    evaluateRows
  };

})();
