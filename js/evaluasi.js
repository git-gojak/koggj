/* =========================================================
   GOJAK TECHOPS — EVALUASI PERANGKAT
   Evaluasi Hardware dan Riwayat Maintenance

   - Evaluasi hardware: Publik dan Admin.
   - Riwayat maintenance: Admin saja.
   - Tidak mengubah database.
   - Data baru dievaluasi setelah tombol Proses Evaluasi ditekan.

   KRITERIA KOMPUTER

   Usia Pakai:
     0–8 tahun  : LAYAK
     9–12 tahun : PERLU DIPERHATIKAN
     13+ tahun  : PERLU DIGANTI

   RAM:
     < 4 GB     : Kritis
     4–7 GB     : Perhatian
     >= 8 GB    : Aman

   Storage:
     HDD saja   : Kritis
     SSD        : Perhatian
     NVMe       : Aman
     Prioritas  : NVMe > SSD > HDD

   Core:
     1          : Kritis
     2–3        : Perhatian
     >= 4       : Aman

   Thread:
     <= 4       : Kritis
     5–11       : Perhatian
     >= 12      : Aman

   Generasi Intel Core:
     Gen 1–3    : Kritis
     Gen 4–6    : Perhatian
     Gen 7+     : Aman

   PRIORITAS HASIL:
     Ada kritis    : PERLU DIGANTI
     Ada perhatian : PERLU DIPERHATIKAN
     Semua aman    : LAYAK

   Filter komponen menggunakan logika AND.
   Ringkasan kategori selalu menghitung seluruh komputer.
   ========================================================= */

(function () {
  "use strict";

  const root = document.getElementById("evaluationRoot");

  if (!root) {
    console.warn("Evaluasi: evaluationRoot tidak ditemukan.");
    return;
  }

  const state = {
    computers: [],
    printers: [],
    maintenance: [],

    view: "hardware",
    loading: false,
    loaded: false,
    processed: false,

    lastUpdated: null,

    filters: {
      type: "all",
      category: "all",
      age: "all",
      ram: "all",
      storage: "all",
      core: "all",
      thread: "all",
      cpu: "all"
    }
  };

  let pageActive = false;

  const $ = (selector, parent = root) =>
    parent.querySelector(selector);

  // =======================================================
  // UTILITAS
  // =======================================================

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function normalizeText(value) {
    return String(value ?? "").trim().toLowerCase();
  }

  function serialKey(value) {
    return String(value ?? "").trim().toUpperCase();
  }

  function normalizeArray(value) {
    if (value?.success === false) {
      throw new Error(
        value.message ||
        value.error ||
        "Server gagal mengirim data."
      );
    }

    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.data)) return value.data;
    if (Array.isArray(value?.items)) return value.items;

    return [];
  }

  function numberValue(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    const match = String(value)
      .replace(",", ".")
      .match(/\d+(\.\d+)?/);

    return match ? Number(match[0]) : null;
  }

  function icon(name) {
    return window.TechOpsIcons
      ? window.TechOpsIcons.render(name)
      : "";
  }

  function isAdmin() {
    return Boolean(
      window.TechOpsAPI &&
      window.TechOpsAPI.isAuthenticated()
    );
  }

  function getComputerAge(year) {
    const value = Number(String(year ?? "").trim());
    const currentYear = new Date().getFullYear();

    if (
      !Number.isInteger(value) ||
      value < 1900 ||
      value > currentYear
    ) {
      return null;
    }

    return currentYear - value;
  }

  function formatAge(age) {
    return age === null
      ? "Tidak diketahui"
      : `${age} tahun`;
  }

  function formatDate(value) {
    if (!value) return "-";

    let date;

    if (value instanceof Date) {
      date = value;
    } else {
      const text = String(value).trim();

      let match = text.match(
        /^(\d{4})-(\d{1,2})-(\d{1,2})/
      );

      if (match) {
        date = new Date(
          Number(match[1]),
          Number(match[2]) - 1,
          Number(match[3])
        );
      } else {
        match = text.match(
          /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/
        );

        if (!match) return "-";

        date = new Date(
          Number(match[3]),
          Number(match[2]) - 1,
          Number(match[1])
        );
      }
    }

    if (isNaN(date.getTime())) return "-";

    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  function parseDate(value) {
    if (!value) return null;

    if (value instanceof Date) {
      return isNaN(value.getTime()) ? null : value;
    }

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

    const date = new Date(year, month - 1, day);

    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }

    return date;
  }

  // =======================================================
  // EVALUASI RAM
  // =======================================================

  function evaluateRam(value) {
    const ram = numberValue(value);

    if (ram === null) {
      return {
        status: "attention",
        value: null,
        reason: "Kapasitas RAM belum tercatat."
      };
    }

    if (ram < 4) {
      return {
        status: "critical",
        value: ram,
        reason: `RAM ${ram} GB masih terbatas dan perlu ditingkatkan.`
      };
    }

    if (ram <= 7) {
      return {
        status: "attention",
        value: ram,
        reason: `RAM ${ram} GB masih perlu diperhatikan.`
      };
    }

    return {
      status: "safe",
      value: ram,
      reason: ""
    };
  }

  // =======================================================
  // EVALUASI GENERASI INTEL CORE
  // =======================================================

  function getIntelGeneration(value) {
    const cpu = String(value ?? "").toUpperCase();

    if (!cpu.trim()) return null;

    // Contoh:
    // i3-7100  = Gen 7
    // i5-10400 = Gen 10
    // i5-12400 = Gen 12
    // i7-14700 = Gen 14

    const match = cpu.match(
      /\bI[3579]\s*[- ]?\s*(\d{4,5})\b/
    );

    if (!match) return null;

    const model = match[1];

    return model.length === 4
      ? Number(model[0])
      : Number(model.slice(0, 2));
  }

  function getCpuGenerationLabel(value) {
    const generation = getIntelGeneration(value);

    return generation === null
      ? "Tidak teridentifikasi"
      : `Intel Core Gen ${generation}`;
  }

  function evaluateCpuGeneration(value) {
    const cpu = String(value ?? "").trim();
    const generation = getIntelGeneration(cpu);

    if (!cpu || generation === null) {
      return {
        status: "attention",
        generation: null,
        reason: !cpu
          ? "Processor belum tercatat."
          : `Generasi processor "${cpu}" belum dapat dipastikan.`
      };
    }

    if (generation <= 3) {
      return {
        status: "critical",
        generation,
        reason: `Intel Core Gen ${generation} sudah perlu diganti.`
      };
    }

    if (generation <= 6) {
      return {
        status: "attention",
        generation,
        reason: `Intel Core Gen ${generation} perlu diperhatikan.`
      };
    }

    return {
      status: "safe",
      generation,
      reason: ""
    };
  }

  // =======================================================
  // EVALUASI STORAGE
  // =======================================================

  function evaluateStorage(value) {
    const storage = normalizeText(value);

    if (!storage) {
      return {
        status: "attention",
        reason: "Jenis storage belum tercatat."
      };
    }

    // Media terbaik menjadi acuan.
    // HDD tambahan tidak membuat status menjadi kritis
    // apabila tersedia SSD atau NVMe.

    if (/\bnvme\b/.test(storage)) {
      return {
        status: "safe",
        reason: ""
      };
    }

    if (/\bssd\b|solid.?state/.test(storage)) {
      return {
        status: "attention",
        reason: "Storage menggunakan SSD."
      };
    }

    if (/\bhdd\b|hard.?disk/.test(storage)) {
      return {
        status: "critical",
        reason: "Storage hanya menggunakan HDD."
      };
    }

    return {
      status: "attention",
      reason: `Jenis storage "${value}" belum dapat dipastikan.`
    };
  }

  // =======================================================
  // EVALUASI CORE
  // =======================================================

  function evaluateCore(value) {
    const core = numberValue(value);

    if (core === null) {
      return {
        status: "attention",
        value: null,
        reason: "Jumlah core belum tercatat."
      };
    }

    if (core <= 1) {
      return {
        status: "critical",
        value: core,
        reason: `Processor hanya memiliki ${core} core.`
      };
    }

    if (core <= 3) {
      return {
        status: "attention",
        value: core,
        reason: `${core} core masih perlu diperhatikan.`
      };
    }

    return {
      status: "safe",
      value: core,
      reason: ""
    };
  }

  // =======================================================
  // EVALUASI THREAD
  // =======================================================

  function evaluateThread(value) {
    const thread = numberValue(value);

    if (thread === null) {
      return {
        status: "attention",
        value: null,
        reason: "Jumlah thread belum tercatat."
      };
    }

    if (thread <= 4) {
      return {
        status: "critical",
        value: thread,
        reason: `Processor hanya memiliki ${thread} thread.`
      };
    }

    if (thread <= 11) {
      return {
        status: "attention",
        value: thread,
        reason: `${thread} thread masih perlu diperhatikan.`
      };
    }

    return {
      status: "safe",
      value: thread,
      reason: ""
    };
  }

  // =======================================================
  // EVALUASI USIA PAKAI
  // =======================================================

  function evaluateAge(year) {
    const age = getComputerAge(year);

    if (age === null) {
      return {
        status: "attention",
        age: null,
        reason: "Usia pakai belum dapat dihitung karena data tahun perangkat tidak valid."
      };
    }

    if (age >= 13) {
      return {
        status: "critical",
        age,
        reason: `Usia pakai ${age} tahun. Perlu diprioritaskan untuk penggantian.`
      };
    }

    if (age >= 9) {
      return {
        status: "attention",
        age,
        reason: `Usia pakai ${age} tahun. Perlu direncanakan peremajaannya.`
      };
    }

    return {
      status: "safe",
      age,
      reason: ""
    };
  }

  // =======================================================
  // EVALUASI HARDWARE KOMPUTER
  // =======================================================

  function evaluateComputerHardware(row) {
    const ram = evaluateRam(row.ram);
    const storage = evaluateStorage(row.storage);
    const core = evaluateCore(row.core);
    const thread = evaluateThread(row.thread);
    const age = evaluateAge(row.tahun);
    const cpu = evaluateCpuGeneration(row.cpu);

    const components = {
      ram,
      storage,
      core,
      thread,
      age,
      cpu
    };

    const all = Object.values(components);

    const critical = all.some(item =>
      item.status === "critical"
    );

    const attention = all.some(item =>
      item.status === "attention"
    );

    let category;

    if (critical) {
      category = "replacement";
    } else if (attention) {
      category = "attention";
    } else {
      category = "suitable";
    }

    const reasons = all
      .filter(item => item.reason)
      .map(item => item.reason);

    return {
      category,
      age: age.age,
      ram: ram.value,
      core: core.value,
      thread: thread.value,
      components,
      reasons
    };
  }

  // =======================================================
  // URUTAN PRIORITAS
  // =======================================================

  function sortHardware(a, b) {
    const ageA = a.age ?? -1;
    const ageB = b.age ?? -1;

    if (ageA !== ageB) return ageB - ageA;

    const coreA = a.core ?? 0;
    const coreB = b.core ?? 0;

    if (coreA !== coreB) return coreA - coreB;

    const threadA = a.thread ?? 0;
    const threadB = b.thread ?? 0;

    return threadA - threadB;
  }

  function getHardwareRecommendations() {
    const evaluated = state.computers.map(row => ({
      row,
      ...evaluateComputerHardware(row)
    }));

    return {
      all: evaluated,

      replacement: evaluated
        .filter(item => item.category === "replacement")
        .sort(sortHardware),

      attention: evaluated
        .filter(item => item.category === "attention")
        .sort(sortHardware),

      suitable: evaluated
        .filter(item => item.category === "suitable")
        .sort(sortHardware)
    };
  }

  // =======================================================
  // FILTER EVALUASI
  // =======================================================

  function matchesComponentFilter(item, key, filter) {
    if (filter === "all") return true;

    const component = item.components[key];

    if (!component) return false;

    if (key === "age") {
      const age = component.age;

      if (age === null) return false;

      if (filter === "0-8") return age <= 8;
      if (filter === "9-12") return age >= 9 && age <= 12;
      if (filter === "13+") return age >= 13;

      return false;
    }

    if (key === "ram") {
      const value = component.value;

      if (value === null) return false;

      if (filter === "critical") return value < 4;
      if (filter === "attention") return value >= 4 && value <= 7;
      if (filter === "safe") return value >= 8;

      return false;
    }

    if (key === "core") {
      const value = component.value;

      if (value === null) return false;

      if (filter === "critical") return value === 1;
      if (filter === "attention") return value >= 2 && value <= 3;
      if (filter === "safe") return value >= 4;

      return false;
    }

    if (key === "thread") {
      const value = component.value;

      if (value === null) return false;

      if (filter === "critical") return value <= 4;
      if (filter === "attention") return value >= 5 && value <= 11;
      if (filter === "safe") return value >= 12;

      return false;
    }

    if (key === "storage" || key === "cpu") {
      return component.status === filter;
    }

    return true;
  }

  function matchesAllFilters(item) {
    const filters = state.filters;

    if (
      filters.category !== "all" &&
      item.category !== filters.category
    ) {
      return false;
    }

    return (
      matchesComponentFilter(item, "age", filters.age) &&
      matchesComponentFilter(item, "ram", filters.ram) &&
      matchesComponentFilter(item, "storage", filters.storage) &&
      matchesComponentFilter(item, "core", filters.core) &&
      matchesComponentFilter(item, "thread", filters.thread) &&
      matchesComponentFilter(item, "cpu", filters.cpu)
    );
  }

  function getFilteredComputers() {
    const evaluated = getHardwareRecommendations().all;

    return evaluated
      .filter(matchesAllFilters)
      .sort(sortHardware);
  }
     // =======================================================
  // MAINTENANCE
  // =======================================================

  function activityType(row) {
    return normalizeText(
      row?.jenis_kegiatan ||
      row?.kegiatan ||
      ""
    );
  }

  function assetType(row) {
    const value = normalizeText(row?.jenis_aset);

    if (["komputer", "computer", "pc"].includes(value)) {
      return "computers";
    }

    if (value === "printer") {
      return "printers";
    }

    return "";
  }

  function maintenanceDate(row) {
    return parseDate(
      row?.Tanggal ||
      row?.tanggal ||
      row?.date
    );
  }

  function getHistory(type, serial) {
    const key = serialKey(serial);

    if (!key) {
      return {
        repair: 0,
        maintenance: 0,
        latestCondition: "",
        latestDate: null
      };
    }

    const rows = state.maintenance.filter(row =>
      assetType(row) === type &&
      serialKey(row.serial) === key
    );

    const sorted = [...rows].sort((a, b) =>
      (maintenanceDate(b)?.getTime() || 0) -
      (maintenanceDate(a)?.getTime() || 0)
    );

    const latest = sorted[0] || null;

    return {
      repair: rows.filter(row =>
        activityType(row) === "perbaikan"
      ).length,

      maintenance: rows.filter(row =>
        activityType(row) === "perawatan"
      ).length,

      latestCondition: normalizeText(
        latest?.kondisi || ""
      ),

      latestDate: latest
        ? maintenanceDate(latest)
        : null
    };
  }

  function getRepairRecommendations(type) {
    const evaluated = state[type].map(row => ({
      row,
      history: getHistory(type, row.serial)
    }));

    const withRepair = evaluated
      .filter(item => item.history.repair > 0)
      .sort((a, b) =>
        b.history.repair - a.history.repair ||
        (b.history.latestDate?.getTime() || 0) -
        (a.history.latestDate?.getTime() || 0)
      );

    const needsReview = evaluated
      .filter(item =>
        item.history.latestCondition === "rusak" ||
        item.history.latestCondition === "perlu perhatian"
      )
      .sort((a, b) => {
        const rank = value => {
          if (value === "rusak") return 2;
          if (value === "perlu perhatian") return 1;
          return 0;
        };

        return rank(b.history.latestCondition) -
          rank(a.history.latestCondition);
      });

    return {
      withRepair,
      needsReview
    };
  }

  // =======================================================
  // IDENTITAS DAN SPESIFIKASI
  // =======================================================

  function deviceName(row, type) {
    return type === "computers"
      ? row.komputer || "Komputer tanpa nama"
      : row.unit || "Unit printer tanpa nama";
  }

  function renderSpecField(name, value, iconName) {
    return `
      <div style="
        display:flex;
        align-items:flex-start;
        gap:8px;
        min-width:0;
        padding:9px 10px;
        border:1px solid var(--border);
        border-radius:10px;
        background:rgba(255,255,255,.025);
      ">
        <span style="flex:0 0 18px;margin-top:1px;">
          ${icon(iconName)}
        </span>

        <div style="min-width:0;flex:1;">
          <small style="
            display:block;
            margin-bottom:3px;
            color:var(--text-muted);
            font-size:10px;
          ">
            ${esc(name)}
          </small>

          <strong style="
            display:block;
            color:var(--text-main);
            font-size:12px;
            font-weight:600;
            line-height:1.5;
            overflow-wrap:anywhere;
          ">
            ${esc(value || "-")}
          </strong>
        </div>
      </div>
    `;
  }

  function computerSpecification(row, age) {
    return `
      <div style="
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:8px;
        margin-top:13px;
      ">
        ${renderSpecField("Processor", row.cpu, "cpu")}
        ${renderSpecField("Generasi CPU", getCpuGenerationLabel(row.cpu), "cpu")}

        ${renderSpecField(
          "Core / Thread",
          `${row.core || "-"} / ${row.thread || "-"}`,
          "core"
        )}

        ${renderSpecField("RAM", row.ram, "ram")}
        ${renderSpecField("Storage", row.storage, "storage")}
        ${renderSpecField("Sistem Operasi", row.os, "os")}

        ${renderSpecField(
          "Usia Pakai",
          formatAge(age),
          "calendar"
        )}
      </div>
    `;
  }

  function printerSpecification(row) {
    return `
      <div style="
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:8px;
        margin-top:13px;
      ">
        ${renderSpecField("Model", row.model, "model")}
        ${renderSpecField("Merek", row.merek, "merek")}
        ${renderSpecField("Jenis Tinta", row.tinta, "tinta")}
        ${renderSpecField("Tanggal FTP", formatDate(row.ftp), "ftp")}
      </div>
    `;
  }

  // =======================================================
  // LABEL KATEGORI
  // =======================================================

  function categoryLabel(category) {
    return {
      replacement: "Perlu Diganti",
      attention: "Perlu Diperhatikan",
      suitable: "Layak"
    }[category] || "-";
  }

  function categoryColor(category) {
    return {
      replacement: "var(--red)",
      attention: "var(--yellow)",
      suitable: "var(--green)"
    }[category] || "var(--text-muted)";
  }

  function categoryBackground(category) {
    return {
      replacement: "rgba(240,100,100,.10)",
      attention: "rgba(242,189,75,.10)",
      suitable: "rgba(80,190,120,.10)"
    }[category] || "transparent";
  }

  // =======================================================
  // KARTU KOMPUTER
  // =======================================================

  function renderHardwareCard(item, index) {
    const row = item.row;
    const category = item.category;

    const color = categoryColor(category);
    const background = categoryBackground(category);

    return `
      <article
        class="glass-card evaluation-device-card"
        style="min-width:0;overflow:hidden;"
      >
        <div style="
          display:flex;
          align-items:center;
          justify-content:space-between;
          flex-wrap:wrap;
          gap:8px;
        ">
          <span style="
            color:var(--blue-light);
            font-size:11px;
            font-weight:700;
          ">
            PRIORITAS ${index + 1}
          </span>

          <span style="
            display:inline-flex;
            align-items:center;
            justify-content:center;
            max-width:100%;
            padding:6px 10px;
            border:1px solid ${color};
            border-radius:20px;
            background:${background};
            color:${color};
            font-size:10px;
            font-weight:700;
            line-height:1.4;
            text-align:center;
          ">
            ${categoryLabel(category)}
          </span>
        </div>

        <div style="min-width:0;margin-top:10px;">
          <h4 style="
            margin:0;
            color:var(--text-main);
            font-size:14px;
            line-height:1.5;
            overflow-wrap:anywhere;
          ">
            ${esc(deviceName(row, "computers"))}
          </h4>

          <div style="
            display:flex;
            align-items:flex-start;
            gap:5px;
            margin-top:5px;
            color:var(--green);
            font-size:11px;
            line-height:1.5;
          ">
            ${icon("pengguna")}
            <span style="min-width:0;overflow-wrap:anywhere;">
              ${esc(row.pengguna || "Pengguna belum tercatat")}
            </span>
          </div>

          <small style="
            display:block;
            margin-top:5px;
            color:var(--text-muted);
            font-size:10px;
            overflow-wrap:anywhere;
          ">
            Serial: ${esc(row.serial || "Tidak tersedia")}
          </small>
        </div>

        ${computerSpecification(row, item.age)}

        <details class="evaluation-detail" style="margin-top:12px;">
          <summary style="
            padding:10px;
            border:1px solid var(--border);
            border-radius:9px;
            background:rgba(255,255,255,.025);
            color:var(--text-secondary);
            font-size:12px;
            font-weight:600;
            cursor:pointer;
          ">
            Alasan Evaluasi
          </summary>

          <div style="
            padding:10px 4px 2px;
            color:var(--text-secondary);
            font-size:12px;
            line-height:1.7;
          ">
            ${item.reasons.length
              ? `<ul style="padding-left:18px;margin:0;">
                  ${item.reasons.map(reason => `
                    <li style="margin-bottom:6px;overflow-wrap:anywhere;">
                      ${esc(reason)}
                    </li>
                  `).join("")}
                </ul>`
              : `<p style="margin:0;">Seluruh kriteria evaluasi terpenuhi.</p>`
            }
          </div>
        </details>
      </article>
    `;
  }

  // =======================================================
  // KARTU PRINTER
  // =======================================================

  function renderPrinterCard(row, index) {
    return `
      <article
        class="glass-card evaluation-device-card"
        style="min-width:0;overflow:hidden;"
      >
        <div style="
          display:flex;
          align-items:center;
          gap:10px;
          min-width:0;
        ">
          <div class="stat-icon teal" style="flex:0 0 38px;">
            ${icon("printer")}
          </div>

          <div style="min-width:0;flex:1;">
            <small style="
              color:var(--blue-light);
              font-size:10px;
              font-weight:700;
            ">
              PRINTER ${index + 1}
            </small>

            <h4 style="
              margin-top:3px;
              color:var(--text-main);
              font-size:14px;
              line-height:1.5;
              overflow-wrap:anywhere;
            ">
              ${esc(row.unit || "Unit tidak tercatat")}
            </h4>

            <small style="
              display:block;
              margin-top:4px;
              color:var(--text-muted);
              font-size:11px;
              overflow-wrap:anywhere;
            ">
              Model: ${esc(row.model || "Tidak tersedia")}
            </small>

            <small style="
              display:block;
              margin-top:3px;
              color:var(--text-muted);
              font-size:10px;
              overflow-wrap:anywhere;
            ">
              Serial: ${esc(row.serial || "Tidak tersedia")}
            </small>
          </div>
        </div>

        ${printerSpecification(row)}
      </article>
    `;
  }

  // =======================================================
  // RINGKASAN HASIL EVALUASI
  // =======================================================

  function renderEvaluationSummary() {
    const result = getHardwareRecommendations();

    return `
      <div class="dashboard-grid">
        <article class="stat-card">
          <div class="stat-icon blue">
            ${icon("komputer")}
          </div>

          <div class="stat-info">
            <span>Total Komputer</span>
            <strong>${state.computers.length}</strong>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon green">
            ${icon("check")}
          </div>

          <div class="stat-info">
            <span>Layak</span>
            <strong>${result.suitable.length}</strong>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon teal">
            ${icon("monitor")}
          </div>

          <div class="stat-info">
            <span>Perlu Diperhatikan</span>
            <strong>${result.attention.length}</strong>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon purple">
            ${icon("history")}
          </div>

          <div class="stat-info">
            <span>Perlu Diganti</span>
            <strong>${result.replacement.length}</strong>
          </div>
        </article>
      </div>
    `;
  }

  // =======================================================
  // DAFTAR HASIL KOMPUTER
  // =======================================================

  function renderFilteredComputerResults() {
    const items = getFilteredComputers();

    return `
      <section class="evaluation-category">
        <div class="evaluation-category-heading">
          <div>
            <h3>Hasil Evaluasi Komputer</h3>
            <p>
              Daftar komputer yang sesuai dengan seluruh filter yang dipilih.
            </p>
          </div>

          <span class="evaluation-count">
            ${items.length} perangkat
          </span>
        </div>

        ${items.length
          ? items.map((item, index) =>
              renderHardwareCard(item, index)
            ).join("")
          : `
            <div class="glass-card evaluation-empty">
              Tidak ada komputer yang sesuai dengan filter tersebut.
            </div>
          `
        }
      </section>
    `;
  }

  // =======================================================
  // DAFTAR PRINTER
  // =======================================================

  function renderPrinterResults() {
    return `
      <section class="evaluation-category">
        <div class="evaluation-category-heading">
          <div>
            <h3>Daftar Printer</h3>
            <p>
              Identitas printer yang terdaftar dalam inventaris.
            </p>
          </div>

          <span class="evaluation-count">
            ${state.printers.length} printer
          </span>
        </div>

        ${state.printers.length
          ? state.printers.map((row, index) =>
              renderPrinterCard(row, index)
            ).join("")
          : `
            <div class="glass-card evaluation-empty">
              Belum ada data printer.
            </div>
          `
        }
      </section>
    `;
       }
     // =======================================================
  // CATATAN KRITERIA
  // =======================================================

  function renderEvaluationNotes() {
    return `
      <section class="glass-card evaluation-notes">
        <h3>Dasar Evaluasi Hardware</h3>

        <ul>
          <li>Usia pakai 0–8 tahun masuk kategori Layak.</li>
          <li>Usia pakai 9–12 tahun masuk kategori Perlu Diperhatikan.</li>
          <li>Usia pakai 13 tahun ke atas masuk kategori Perlu Diganti.</li>
          <li>RAM di bawah 4 GB kritis; 4–7 GB perhatian; 8 GB atau lebih aman.</li>
          <li>NVMe aman, SSD perhatian, dan HDD saja kritis.</li>
          <li>Jika terdapat beberapa media penyimpanan, penilaian mengikuti media terbaik: NVMe, SSD, kemudian HDD.</li>
          <li>Core 1 kritis; 2–3 perhatian; 4 atau lebih aman.</li>
          <li>Thread 4 atau kurang kritis; 5–11 perhatian; 12 atau lebih aman.</li>
          <li>Jika ada satu kriteria kritis, hasil akhir menjadi Perlu Diganti.</li>
          <li>Jika tidak ada kritis tetapi ada perhatian, hasil akhir menjadi Perlu Diperhatikan.</li>
          <li>Data yang kosong atau tidak dikenali tidak dianggap aman.</li>
          <li>Generasi Intel Core 1–3 kritis; Gen 4–6 perhatian; Gen 7 ke atas aman. Core i3 Gen 7–10 tetap masuk kategori aman untuk kriteria generasi.</li>
          <li>Processor selain Intel Core atau generasi yang tidak dapat dikenali diberi status Perlu Diperhatikan.</li>
          <li>GPU, OS, dan riwayat maintenance tidak menentukan kategori hardware.</li>
        </ul>
      </section>
    `;
  }

  // =======================================================
  // FILTER EVALUASI
  // =======================================================

  function renderSelect(label, key, options) {
    return `
      <label style="
        display:block;
        min-width:0;
      ">
        <span style="
          display:block;
          margin-bottom:6px;
          color:var(--text-secondary);
          font-size:12px;
          font-weight:600;
        ">
          ${label}
        </span>

        <select
          class="inventory-input"
          data-evaluation-filter="${key}"
          style="
            width:100%;
            min-width:0;
            min-height:42px;
          "
        >
          ${options.map(option => `
            <option
              value="${option.value}"
              ${state.filters[key] === option.value ? "selected" : ""}
            >
              ${option.label}
            </option>
          `).join("")}
        </select>
      </label>
    `;
  }

  function renderFilterPanel() {
    const typeOptions = [
      { value: "all", label: "Semua Perangkat" },
      { value: "computers", label: "Komputer" },
      { value: "printers", label: "Printer" }
    ];

    const categoryOptions = [
      { value: "all", label: "Semua Kategori" },
      { value: "suitable", label: "Layak" },
      { value: "attention", label: "Perlu Diperhatikan" },
      { value: "replacement", label: "Perlu Diganti" }
    ];

    const ageOptions = [
      { value: "all", label: "Semua Usia" },
      { value: "0-8", label: "0–8 tahun" },
      { value: "9-12", label: "9–12 tahun" },
      { value: "13+", label: "13 tahun ke atas" }
    ];

    const ramOptions = [
      { value: "all", label: "Semua RAM" },
      { value: "critical", label: "Kritis — di bawah 4 GB" },
      { value: "attention", label: "Perhatian — 4–7 GB" },
      { value: "safe", label: "Aman — 8 GB ke atas" }
    ];

    const cpuOptions = [
      { value: "all", label: "Semua Generasi CPU" },
      { value: "critical", label: "Kritis — Gen 1–3" },
      { value: "attention", label: "Perhatian — Gen 4–6 / tidak diketahui" },
      { value: "safe", label: "Aman — Gen 7 ke atas" }
    ];

    const storageOptions = [
      { value: "all", label: "Semua Storage" },
      { value: "critical", label: "Kritis — HDD" },
      { value: "attention", label: "Perhatian — SSD" },
      { value: "safe", label: "Aman — NVMe" }
    ];

    const coreOptions = [
      { value: "all", label: "Semua Core" },
      { value: "critical", label: "Kritis — 1 core" },
      { value: "attention", label: "Perhatian — 2–3 core" },
      { value: "safe", label: "Aman — 4 core ke atas" }
    ];

    const threadOptions = [
      { value: "all", label: "Semua Thread" },
      { value: "critical", label: "Kritis — 4 ke bawah" },
      { value: "attention", label: "Perhatian — 5–11" },
      { value: "safe", label: "Aman — 12 ke atas" }
    ];

    return `
      <section class="glass-card" style="margin-bottom:16px;">
        <div style="
          display:flex;
          align-items:flex-start;
          justify-content:space-between;
          flex-wrap:wrap;
          gap:10px;
        ">
          <div>
            <h3 style="margin:0;">
              Kriteria Evaluasi
            </h3>

            <p style="
              margin:5px 0 0;
              color:var(--text-muted);
              font-size:12px;
              line-height:1.5;
            ">
              Pilih kriteria terlebih dahulu. Data baru diproses setelah tombol Proses Evaluasi ditekan.
            </p>
          </div>
        </div>

        <div style="
          display:grid;
          grid-template-columns:repeat(auto-fit,minmax(190px,1fr));
          gap:12px;
          margin-top:17px;
        ">
          ${renderSelect("Jenis Perangkat", "type", typeOptions)}
          ${renderSelect("Kategori Hasil", "category", categoryOptions)}
          ${renderSelect("Usia Pakai", "age", ageOptions)}
          ${renderSelect("RAM", "ram", ramOptions)}
          ${renderSelect("Storage", "storage", storageOptions)}
          ${renderSelect("Core", "core", coreOptions)}
          ${renderSelect("Thread", "thread", threadOptions)}
          ${renderSelect("Generasi Intel Core", "cpu", cpuOptions)}
        </div>

        <div style="
          display:flex;
          flex-wrap:wrap;
          gap:8px;
          margin-top:18px;
        ">
          <button
            type="button"
            class="inventory-button"
            id="evaluationReset"
          >
            Reset Filter
          </button>

          <button
            type="button"
            class="inventory-button inventory-primary"
            id="evaluationProcess"
            style="flex:1 1 180px;"
          >
            ${icon("check")} Proses Evaluasi
          </button>
        </div>
      </section>
    `;
  }

  // =======================================================
  // RIWAYAT MAINTENANCE
  // =======================================================

  function renderHistory(history) {
    const condition = history.latestCondition
      ? history.latestCondition.replace(/\b\w/g, char =>
          char.toUpperCase()
        )
      : "Belum ada catatan kondisi";

    return `
      <div class="evaluation-history">
        <div>
          <span>Perbaikan</span>
          <strong>${history.repair} kali tercatat</strong>
        </div>

        <div>
          <span>Perawatan</span>
          <strong>${history.maintenance} kali tercatat</strong>
        </div>

        <div>
          <span>Kondisi terakhir</span>
          <strong>${esc(condition)}</strong>
        </div>

        <div>
          <span>Tanggal catatan terakhir</span>
          <strong>
            ${history.latestDate
              ? esc(formatDate(history.latestDate))
              : "-"}
          </strong>
        </div>
      </div>
    `;
  }

  function renderRepairCard(item, index, type) {
    const row = item.row;
    const history = item.history;

    const condition = history.latestCondition;

    const needsReview =
      condition === "rusak" ||
      condition === "perlu perhatian";

    const label = needsReview
      ? "Perlu Ditinjau"
      : "Ada Riwayat Perbaikan";

    return `
      <article class="glass-card evaluation-device-card">
        <div class="evaluation-device-heading">
          <div>
            <span class="evaluation-number">
              Data ${index + 1}
            </span>

            <h4>${esc(deviceName(row, type))}</h4>

            <small>
              Serial: ${esc(row.serial || "Tidak tersedia")}
            </small>

            ${type === "computers" ? `
              <small>
                Pengguna: ${esc(row.pengguna || "Tidak tercatat")}
              </small>
            ` : ""}
          </div>

          <span class="evaluation-badge ${needsReview ? "evaluation-yellow" : ""}">
            ${label}
          </span>
        </div>

        ${type === "computers"
          ? computerSpecification(
              row,
              getComputerAge(row.tahun)
            )
          : printerSpecification(row)
        }

        ${renderHistory(history)}

        ${!serialKey(row.serial) ? `
          <p class="evaluation-warning">
            Serial kosong. Riwayat Maintenance tidak dapat dicocokkan.
          </p>
        ` : ""}
      </article>
    `;
  }

  function renderRepairCategory(title, description, items, type) {
    return `
      <section class="evaluation-category">
        <div class="evaluation-category-heading">
          <div>
            <h3>${title}</h3>
            <p>${description}</p>
          </div>

          <span class="evaluation-count">
            ${items.length} perangkat
          </span>
        </div>

        ${items.length
          ? items.map((item, index) =>
              renderRepairCard(item, index, type)
            ).join("")
          : `
            <div class="glass-card evaluation-empty">
              Tidak ada data yang sesuai.
            </div>
          `
        }
      </section>
    `;
  }

  function renderRepairPageForType(type) {
    if (!isAdmin()) {
      return `
        <section class="glass-card">
          <h3>Akses Admin diperlukan</h3>
          <p>Riwayat maintenance hanya tersedia untuk Admin.</p>
        </section>
      `;
    }

    const isComputer = type === "computers";
    const result = getRepairRecommendations(type);

    const totalRepair = result.withRepair.reduce(
      (total, item) => total + item.history.repair,
      0
    );

    const totalMaintenance = result.withRepair.reduce(
      (total, item) => total + item.history.maintenance,
      0
    );

    return `
      <div class="dashboard-grid">
        <article class="stat-card">
          <div class="stat-icon blue">
            ${icon(isComputer ? "komputer" : "printer")}
          </div>

          <div class="stat-info">
            <span>Perangkat dengan Catatan Perbaikan</span>
            <strong>${result.withRepair.length}</strong>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon purple">
            ${icon("history")}
          </div>

          <div class="stat-info">
            <span>Total Perbaikan Tercatat</span>
            <strong>${totalRepair}</strong>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon teal">
            ${icon("monitor")}
          </div>

          <div class="stat-info">
            <span>Total Perawatan Tercatat</span>
            <strong>${totalMaintenance}</strong>
          </div>
        </article>
      </div>

      ${renderRepairCategory(
        "Kondisi Terakhir Perlu Ditinjau",
        "Perangkat dengan kondisi terakhir Rusak atau Perlu Perhatian.",
        result.needsReview,
        type
      )}

      ${renderRepairCategory(
        "Ada Riwayat Perbaikan",
        "Daftar perangkat yang memiliki catatan Perbaikan pada sistem.",
        result.withRepair,
        type
      )}

      <section class="glass-card evaluation-notes">
        <h3>Catatan Riwayat Maintenance</h3>

        <ul>
          <li>Jumlah Perbaikan dan Perawatan dihitung secara terpisah.</li>
          <li>Perawatan rutin tidak dihitung sebagai kerusakan atau perbaikan.</li>
          <li>Riwayat dicocokkan menggunakan jenis aset dan serial perangkat.</li>
          <li>Kondisi terakhir mengikuti catatan Maintenance dengan tanggal terbaru.</li>
          <li>Tidak adanya catatan perbaikan bukan berarti perangkat belum pernah mengalami kerusakan.</li>
        </ul>
      </section>
    `;
  }

  function renderRepairPage() {
    if (!isAdmin()) {
      return `
        <section class="glass-card">
          <h3>Akses Admin diperlukan</h3>
          <p>Riwayat maintenance hanya tersedia untuk Admin.</p>
        </section>
      `;
    }

    const type = state.filters.type;

    if (type === "all") {
      return `
        ${renderRepairPageForType("computers")}
        ${renderRepairPageForType("printers")}
      `;
    }

    return renderRepairPageForType(type);
  }
     // =======================================================
  // HASIL EVALUASI
  // =======================================================

  function renderProcessedResults() {
    const type = state.filters.type;

    if (type === "printers") {
      return renderPrinterResults();
    }

    let html = `
      ${renderEvaluationSummary()}
      ${renderFilteredComputerResults()}
    `;

    if (type === "all") {
      html += renderPrinterResults();
    }

    html += renderEvaluationNotes();

    return html;
  }

  // =======================================================
  // TAMPILAN UTAMA
  // =======================================================

  function renderResultsArea() {
    if (state.view === "repair") {
      return renderRepairPage();
    }

    if (!state.processed) {
      return `
        <section class="glass-card evaluation-empty" style="
          padding:24px;
          text-align:center;
        ">
          <div style="font-size:28px;margin-bottom:8px;">
            ${icon("monitor")}
          </div>

          <strong style="display:block;">
            Evaluasi Belum Diproses
          </strong>

          <p style="
            margin:7px 0 0;
            color:var(--text-muted);
            font-size:12px;
            line-height:1.6;
          ">
            Pilih kriteria evaluasi, kemudian tekan tombol
            Proses Evaluasi untuk menampilkan hasil.
          </p>
        </section>
      `;
    }

    return renderProcessedResults();
  }

  function render() {
    const updated = state.lastUpdated
      ? new Intl.DateTimeFormat("id-ID", {
          dateStyle: "medium",
          timeStyle: "short"
        }).format(state.lastUpdated)
      : "-";

    root.innerHTML = `
      <div class="inventory-page evaluation-page">
        <div class="inventory-heading">
          <div>
            <span class="inventory-eyebrow">
              GOJAK TECHOPS
            </span>

            <h2>Evaluasi Perangkat</h2>

            <p>
              Evaluasi kondisi hardware dan riwayat maintenance
              perangkat secara terpisah.
            </p>
          </div>

          <button
            type="button"
            class="inventory-button inventory-primary"
            id="evaluationRefresh"
            ${state.loading ? "disabled" : ""}
          >
            ${state.loading ? "Memuat..." : "Perbarui Data"}
          </button>
        </div>

        ${isAdmin() ? `
          <section class="glass-card" style="
            display:flex;
            align-items:center;
            justify-content:space-between;
            flex-wrap:wrap;
            gap:10px;
          ">
            <div>
              <strong style="font-size:13px;">
                Tampilan Evaluasi
              </strong>

              <p style="
                margin:4px 0 0;
                color:var(--text-muted);
                font-size:11px;
              ">
                Pilih evaluasi hardware atau riwayat maintenance.
              </p>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <button
                type="button"
                class="inventory-button ${state.view === "hardware" ? "inventory-primary" : ""}"
                data-view="hardware"
              >
                ${icon("monitor")} Hardware
              </button>

              <button
                type="button"
                class="inventory-button ${state.view === "repair" ? "inventory-primary" : ""}"
                data-view="repair"
              >
                ${icon("history")} Riwayat Maintenance
              </button>
            </div>
          </section>
        ` : ""}

        ${state.view === "hardware"
          ? renderFilterPanel()
          : `
            <section class="glass-card">
              <label style="display:block;">
                <span style="
                  display:block;
                  margin-bottom:6px;
                  font-size:12px;
                  font-weight:600;
                ">
                  Jenis Perangkat
                </span>

                <select
                  class="inventory-input"
                  id="repairDeviceType"
                  style="width:100%;max-width:300px;"
                >
                  <option value="all" ${state.filters.type === "all" ? "selected" : ""}>Semua Perangkat</option>
                  <option value="computers" ${state.filters.type === "computers" ? "selected" : ""}>Komputer</option>
                  <option value="printers" ${state.filters.type === "printers" ? "selected" : ""}>Printer</option>
                </select>
              </label>
            </section>
          `
        }

        <div id="evaluationResults">
          ${renderResultsArea()}
        </div>

        <div class="inventory-footer">
          Data diperbarui: ${esc(updated)}
        </div>
      </div>
    `;

    bindEvents();
  }

  // =======================================================
  // EVENT
  // =======================================================

  function bindEvents() {
    $("#evaluationRefresh")?.addEventListener(
      "click",
      () => openPage(true)
    );

    root.querySelectorAll("[data-view]").forEach(button => {
      button.addEventListener("click", () => {
        state.view = button.dataset.view;
        state.processed = false;
        render();
      });
    });

    root.querySelectorAll("[data-evaluation-filter]").forEach(select => {
      select.addEventListener("change", () => {
        const key = select.dataset.evaluationFilter;

        state.filters[key] = select.value;
        state.processed = false;

        const results = $("#evaluationResults");

        if (results) {
          results.innerHTML = `
            <section class="glass-card evaluation-empty" style="
              padding:24px;
              text-align:center;
            ">
              Pilihan berubah. Tekan Proses Evaluasi untuk
              menampilkan hasil terbaru.
            </section>
          `;
        }
      });
    });

    $("#evaluationProcess")?.addEventListener("click", () => {
      state.processed = true;

      const results = $("#evaluationResults");

      if (results) {
        results.innerHTML = renderProcessedResults();
      }
    });

    $("#evaluationReset")?.addEventListener("click", () => {
      state.filters = {
        type: "all",
        category: "all",
        age: "all",
        ram: "all",
        storage: "all",
        core: "all",
        thread: "all",
        cpu: "all"
      };

      state.processed = false;
      render();
    });

    $("#repairDeviceType")?.addEventListener("change", event => {
      state.filters.type = event.target.value;

      const results = $("#evaluationResults");

      if (results) {
        results.innerHTML = renderRepairPage();
      }
    });
  }

  // =======================================================
  // PESAN
  // =======================================================

  function renderMessage(title, message) {
    root.innerHTML = `
      <div class="inventory-page">
        <section class="glass-card">
          <div class="card-heading">
            <h3>${esc(title)}</h3>
            <p>${esc(message)}</p>
          </div>
        </section>
      </div>
    `;
  }

  // =======================================================
  // MEMUAT DATA
  // =======================================================

  async function loadData() {
    const api = window.TechOpsAPI;

    if (!api) {
      throw new Error("TechOpsAPI tidak tersedia.");
    }

    const admin = isAdmin();

    const getData = admin
      ? api.get.bind(api)
      : api.getPublic.bind(api);

    const results = await Promise.all([
      getData("computers.list", {
        includeArchived: false
      }),

      getData("printers.list", {
        includeArchived: false
      })
    ]);

    state.computers = normalizeArray(results[0]);
    state.printers = normalizeArray(results[1]);

    if (admin) {
      const maintenance = await api.get("maintenance.list");
      state.maintenance = normalizeArray(maintenance);
    } else {
      state.maintenance = [];
      state.view = "hardware";
    }

    state.processed = false;
    state.lastUpdated = new Date();
    state.loaded = true;
  }

  // =======================================================
  // BUKA HALAMAN
  // =======================================================

  async function openPage(forceRefresh = false) {
    if (state.loading) return;

    if (state.loaded && !forceRefresh) {
      render();
      return;
    }

    state.loading = true;

    renderMessage(
      "Memuat evaluasi perangkat",
      "Sedang membaca data komputer dan printer..."
    );

    let success = false;

    try {
      await loadData();
      success = true;

    } catch (error) {
      console.error("Evaluasi perangkat:", error);

      renderMessage(
        "Data belum dapat dimuat",
        error.message || "Periksa koneksi lalu coba kembali."
      );

    } finally {
      state.loading = false;

      if (success) {
        render();
      }
    }
  }

  // =======================================================
  // NAVIGASI
  // =======================================================

  document.addEventListener(
    "techops:pagechange",
    event => {
      pageActive = event.detail?.page === "connectivity";

      if (pageActive) {
        openPage();
      }
    }
  );

  // =======================================================
  // SINKRONISASI AUTENTIKASI
  // =======================================================

  if (window.TechOpsAPI?.onAuthChange) {
    window.TechOpsAPI.onAuthChange(() => {
      state.loaded = false;

      state.computers = [];
      state.printers = [];
      state.maintenance = [];

      state.processed = false;

      if (!isAdmin()) {
        state.view = "hardware";
      }

      if (pageActive) {
        openPage(true);
      }
    });
  }

  // =======================================================
  // API MODUL
  // =======================================================

  window.EvaluasiPerangkat = {
    openPage,
    refresh: () => openPage(true)
  };

})();
