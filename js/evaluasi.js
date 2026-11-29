
/* =========================================================
   GOJAK TECHOPS — EVALUASI PERANGKAT
   Evaluasi Hardware dan Riwayat Maintenance

   - Evaluasi hardware: Publik dan Admin.
   - Riwayat maintenance: Admin saja.
   - Tidak mengubah database.
   - Hasil evaluasi diproses setelah tombol ditekan.
   - Menggunakan CSS dan ikon bawaan TechOps UI.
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
    const api = window.TechOpsAPI;

    return Boolean(
      api &&
      typeof api.isAuthenticated === "function" &&
      api.isAuthenticated()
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

  function formatDate(value) {
    if (!value) return "-";

    const date = parseDate(value);

    if (!date) return "-";

    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  // =======================================================
  // STATUS EVALUASI
  // =======================================================

  const STATUS = {
    critical: "replacement",
    attention: "attention",
    safe: "suitable"
  };

  function result(status, reason = "", extra = {}) {
    return {
      status,
      reason,
      ...extra
    };
  }

  // =======================================================
  // EVALUASI RAM
  // =======================================================

  function getRamCapacity(value) {
    return numberValue(value);
  }

  function getRamType(value) {
    const text = String(value ?? "").toUpperCase();

    const match = text.match(/\bDDR\s*([345])\b/);

    return match ? `DDR${match[1]}` : null;
  }

  function evaluateRam(value) {
    const ram = getRamCapacity(value);
    const ddr = getRamType(value);

    if (ram === null) {
      return result(
        "attention",
        "Kapasitas RAM belum dapat dibaca.",
        { value: null, ddr }
      );
    }

    // DDR3: seluruh kapasitas masuk Perlu Diganti.
    if (ddr === "DDR3") {
      return result(
        "critical",
        `RAM ${ram} GB menggunakan DDR3.`,
        { value: ram, ddr }
      );
    }

    // Kapasitas di bawah 4 GB.
    if (ram < 4) {
      return result(
        "critical",
        `RAM ${ram} GB masih terlalu kecil.`,
        { value: ram, ddr }
      );
    }

    // DDR4: 4 sampai 8 GB perlu diperhatikan.
    if (ddr === "DDR4") {
      if (ram <= 8) {
        return result(
          "attention",
          `RAM DDR4 ${ram} GB perlu ditingkatkan.`,
          { value: ram, ddr }
        );
      }

      return result(
        "safe",
        "",
        { value: ram, ddr }
      );
    }

    // DDR5: 4 sampai 7 GB perlu diperhatikan.
    if (ddr === "DDR5") {
      if (ram <= 7) {
        return result(
          "attention",
          `RAM DDR5 ${ram} GB masih perlu diperhatikan.`,
          { value: ram, ddr }
        );
      }

      return result(
        "safe",
        "",
        { value: ram, ddr }
      );
    }

    // Jika jenis DDR tidak diketahui, gunakan
    // batas kapasitas dasar yang sudah disepakati.
    if (ram <= 7) {
      return result(
        "attention",
        `RAM ${ram} GB perlu diperhatikan. Jenis DDR belum dikenali.`,
        { value: ram, ddr }
      );
    }

    return result(
      "attention",
      "Jenis DDR RAM belum dapat dipastikan.",
      { value: ram, ddr }
    );
  }

  // =======================================================
  // EVALUASI KELAS PROSESOR
  // =======================================================

  function getCpuClass(value) {
    const cpu = String(value ?? "").toUpperCase();

    if (!cpu.trim()) return null;

    // Intel Core i3, i5, i7, i9.
    let match = cpu.match(
      /\bCORE\s*I([3579])\b|\bI([3579])[-\s]?\d{4,5}\b/
    );

    if (match) {
      return Number(match[1] || match[2]);
    }

    // AMD Ryzen 3, Ryzen 5, Ryzen 7, Ryzen 9.
    match = cpu.match(
      /\bRYZEN\s*([3579])\b/
    );

    if (match) {
      return Number(match[1]);
    }

    return null;
  }

  function cpuClassLabel(value) {
    const cpuClass = getCpuClass(value);

    if (cpuClass === null) {
      return "Tidak teridentifikasi";
    }

    const cpu = String(value ?? "").toUpperCase();

    return cpu.includes("RYZEN")
      ? `AMD Ryzen ${cpuClass}`
      : `Intel Core i${cpuClass}`;
  }

  function evaluateCpu(value) {
    const cpu = String(value ?? "").trim();
    const cpuClass = getCpuClass(cpu);

    if (!cpu || cpuClass === null) {
      return result(
        "attention",
        cpu
          ? `Kelas prosesor "${cpu}" belum dapat dikenali.`
          : "Processor belum tercatat.",
        { cpuClass: null }
      );
    }

    if (cpuClass === 3) {
      return result(
        "attention",
        `${cpuClassLabel(cpu)} masuk kategori Perlu Diperhatikan.`,
        { cpuClass }
      );
    }

    return result(
      "safe",
      "",
      { cpuClass }
    );
  }

  // =======================================================
  // EVALUASI STORAGE
  // =======================================================

  function evaluateStorage(value) {
    const storage = normalizeText(value);

    if (!storage) {
      return result(
        "attention",
        "Jenis storage belum tercatat."
      );
    }

    // Media terbaik menjadi penentu.
    // NVMe > SSD > HDD.

    if (/\bnvme\b/.test(storage)) {
      return result("safe");
    }

    if (/\bssd\b|solid.?state/.test(storage)) {
      return result(
        "attention",
        "Storage menggunakan SSD."
      );
    }

    if (/\bhdd\b|hard.?disk/.test(storage)) {
      return result(
        "critical",
        "Storage hanya menggunakan HDD."
      );
    }

    return result(
      "attention",
      `Jenis storage "${value}" belum dapat dipastikan.`
    );
  }

  // =======================================================
  // EVALUASI CORE
  // =======================================================

  function evaluateCore(value) {
    const core = numberValue(value);

    if (core === null) {
      return result(
        "attention",
        "Jumlah core belum tercatat.",
        { value: null }
      );
    }

    if (core <= 1) {
      return result(
        "critical",
        `Processor hanya memiliki ${core} core.`,
        { value: core }
      );
    }

    if (core <= 3) {
      return result(
        "attention",
        `${core} core masih perlu diperhatikan.`,
        { value: core }
      );
    }

    return result(
      "safe",
      "",
      { value: core }
    );
  }

  // =======================================================
  // EVALUASI THREAD
  // =======================================================

  function evaluateThread(value) {
    const thread = numberValue(value);

    if (thread === null) {
      return result(
        "attention",
        "Jumlah thread belum tercatat.",
        { value: null }
      );
    }

    if (thread <= 4) {
      return result(
        "critical",
        `Processor hanya memiliki ${thread} thread.`,
        { value: thread }
      );
    }

    if (thread <= 11) {
      return result(
        "attention",
        `${thread} thread masih perlu diperhatikan.`,
        { value: thread }
      );
    }

    return result(
      "safe",
      "",
      { value: thread }
    );
  }

  // =======================================================
  // EVALUASI USIA PAKAI
  // =======================================================

  function evaluateAge(year) {
    const age = getComputerAge(year);

    if (age === null) {
      return result(
        "attention",
        "Usia perangkat belum dapat dihitung.",
        { age: null }
      );
    }

    if (age >= 13) {
      return result(
        "critical",
        `Usia pakai ${age} tahun.`,
        { age }
      );
    }

    if (age >= 9) {
      return result(
        "attention",
        `Usia pakai ${age} tahun.`,
        { age }
      );
    }

    return result(
      "safe",
      "",
      { age }
    );
  }

  // =======================================================
  // PENENTUAN HASIL MAYORITAS
  // =======================================================

  function determineMajority(components) {
    const counts = {
      suitable: 0,
      attention: 0,
      replacement: 0
    };

    Object.values(components).forEach(item => {
      const category = STATUS[item.status];

      if (category) {
        counts[category]++;
      }
    });

    const maxVotes = Math.max(
      counts.suitable,
      counts.attention,
      counts.replacement
    );

    // Jika seri, pilih kategori yang lebih rendah:
    // Perlu Diganti > Perlu Diperhatikan > Layak.
    if (counts.replacement === maxVotes) {
      return {
        category: "replacement",
        counts
      };
    }

    if (counts.attention === maxVotes) {
      return {
        category: "attention",
        counts
      };
    }

    return {
      category: "suitable",
      counts
    };
  }

  // =======================================================
  // EVALUASI HARDWARE KOMPUTER
  // =======================================================

  function evaluateComputerHardware(row) {
    const components = {
      age: evaluateAge(row.tahun),
      cpu: evaluateCpu(row.cpu),
      core: evaluateCore(row.core),
      thread: evaluateThread(row.thread),
      ram: evaluateRam(row.ram),
      storage: evaluateStorage(row.storage)
    };

    // Hasil awal berdasarkan suara terbanyak enam kriteria.
    const majority = determineMajority(components);

    // -------------------------------------------------------
    // PENGECUALIAN PLATFORM LAMA
    //
    // Jika seluruh kondisi berikut terpenuhi:
    // 1. Usia perangkat minimal 9 tahun.
    // 2. Prosesor Intel Core i3 atau AMD Ryzen 3.
    // 3. Jumlah core maksimal 2.
    // 4. RAM menggunakan DDR3.
    //
    // Maka hasil akhir otomatis Perlu Diganti.
    // -------------------------------------------------------

    const age = components.age.age;
    const cpuClass = components.cpu.cpuClass;
    const core = components.core.value;
    const ramType = components.ram.ddr;

    const platformNotUpgradeable =
      age !== null &&
      age >= 9 &&
      cpuClass === 3 &&
      core !== null &&
      core <= 2 &&
      ramType === "DDR3";

    const finalCategory = platformNotUpgradeable
      ? "replacement"
      : majority.category;

    const reasons = Object.values(components)
      .filter(item => item.reason)
      .map(item => item.reason);

    if (platformNotUpgradeable) {
      reasons.unshift(
        "Platform sudah tidak layak di-upgrade: usia minimal 9 tahun, " +
        "prosesor Core i3 atau Ryzen 3, maksimal 2 Core, dan RAM DDR3. " +
        "Peningkatan kemampuan membutuhkan penggantian komponen utama."
      );
    }

    return {
      category: finalCategory,
      counts: majority.counts,
      age: components.age.age,
      ram: components.ram.value,
      core: components.core.value,
      thread: components.thread.value,
      platformNotUpgradeable,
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
      if (filter === "9-12") {
        return age >= 9 && age <= 12;
      }
      if (filter === "13+") return age >= 13;

      return false;
    }

    if (key === "ram") {
      return component.status === filter;
    }

    if (key === "core") {
      const value = component.value;

      if (value === null) return false;

      if (filter === "critical") return value <= 1;
      if (filter === "attention") {
        return value >= 2 && value <= 3;
      }
      if (filter === "safe") return value >= 4;

      return false;
    }

    if (key === "thread") {
      const value = component.value;

      if (value === null) return false;

      if (filter === "critical") return value <= 4;
      if (filter === "attention") {
        return value >= 5 && value <= 11;
      }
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

    // Semua filter komponen menggunakan logika AND.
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
    return getHardwareRecommendations().all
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

    const allHistory = state.maintenance.filter(row =>
      assetType(row) === type
    );

    return {
      withRepair,
      needsReview,

      totalRepair: allHistory.filter(row =>
        activityType(row) === "perbaikan"
      ).length,

      totalMaintenance: allHistory.filter(row =>
        activityType(row) === "perawatan"
      ).length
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
      <div class="inventory-detail-item">
        <div class="evaluation-spec-heading">
          ${icon(iconName)}
          <small>${esc(name)}</small>
        </div>

        <strong>${esc(value || "-")}</strong>
      </div>
    `;
  }

  function computerSpecification(row, age) {
    return `
      <div class="inventory-detail-grid">
        ${renderSpecField("Processor", row.cpu, "cpu")}

        ${renderSpecField(
          "Kelas Prosesor",
          cpuClassLabel(row.cpu),
          "cpu"
        )}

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
          "tahun"
        )}
      </div>
    `;
  }

  function printerSpecification(row) {
    return `
      <div class="inventory-detail-grid">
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

  function categoryClass(category) {
    return {
      replacement: "evaluation-replacement",
      attention: "evaluation-attention",
      suitable: "evaluation-suitable"
    }[category] || "";
  }

  // =======================================================
  // KARTU KOMPUTER
  // =======================================================

  function renderHardwareCard(item, index) {
    const row = item.row;
    const category = item.category;

    return `
      <article class="glass-card evaluation-device-card">
        <div class="evaluation-card-top">
          <span class="evaluation-number">
            PRIORITAS ${index + 1}
          </span>

          <span class="evaluation-badge ${categoryClass(category)}">
            ${categoryLabel(category)}
          </span>
        </div>

        <div class="evaluation-device-heading">
          <div>
            <h4>${esc(deviceName(row, "computers"))}</h4>

            <p class="evaluation-user">
              ${icon("pengguna")}
              ${esc(row.pengguna || "Pengguna belum tercatat")}
            </p>

            <small>
              Serial: ${esc(row.serial || "Tidak tersedia")}
            </small>
          </div>
        </div>

        ${computerSpecification(row, item.age)}

        <details class="evaluation-detail">
          <summary>Alasan Evaluasi</summary>

          <div class="evaluation-reasons">
            <p>
              Suara Layak: ${item.counts.suitable},
              Perlu Diperhatikan: ${item.counts.attention},
              Perlu Diganti: ${item.counts.replacement}.
            </p>

            ${item.reasons.length
              ? `
                <ul>
                  ${item.reasons.map(reason => `
                    <li>${esc(reason)}</li>
                  `).join("")}
                </ul>
              `
              : `<p>Seluruh kriteria masuk kategori Layak.</p>`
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
      <article class="glass-card evaluation-device-card">
        <div class="evaluation-device-heading">
          <div class="stat-icon teal">
            ${icon("printer")}
          </div>

          <div>
            <span class="evaluation-number">
              PRINTER ${index + 1}
            </span>

            <h4>${esc(row.unit || "Unit tidak tercatat")}</h4>

            <small>
              Model: ${esc(row.model || "Tidak tersedia")}
            </small>

            <small>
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
        <div class="section-heading">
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
            <div class="empty-state">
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
        <div class="section-heading">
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
            <div class="empty-state">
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
        <div class="card-heading">
          <h3>Dasar Evaluasi Hardware</h3>
        </div>

        <ul>
          <li>Usia 0–8 tahun Layak; 9–12 tahun Perlu Diperhatikan; 13 tahun ke atas Perlu Diganti.</li>
          <li>Intel Core i3 dan Ryzen 3 Perlu Diperhatikan.</li>
          <li>Intel Core i5/i7/i9 dan Ryzen 5/7/9 Layak.</li>
          <li>Core 1 Perlu Diganti; 2–3 Perlu Diperhatikan; 4 ke atas Layak.</li>
          <li>Thread 4 ke bawah Perlu Diganti; 5–11 Perlu Diperhatikan; 12 ke atas Layak.</li>
          <li>RAM di bawah 4 GB Perlu Diganti.</li>
          <li>DDR3 masuk Perlu Diganti untuk semua kapasitas.</li>
          <li>DDR4 sampai 8 GB Perlu Diperhatikan; di atas 8 GB Layak.</li>
          <li>DDR5 4–7 GB Perlu Diperhatikan; 8 GB ke atas Layak.</li>
          <li>NVMe Layak; SSD Perlu Diperhatikan; HDD saja Perlu Diganti.</li>
          <li>Jika terdapat beberapa media penyimpanan, penilaian mengikuti media terbaik: NVMe, SSD, kemudian HDD.</li>
          <li>Hasil akhir mengikuti kategori dengan suara terbanyak dari enam kriteria.</li>
          <li>Jika terjadi seri, dipilih kategori yang lebih rendah.</li>
          <li>Jika usia minimal 9 tahun, prosesor Core i3 atau Ryzen 3, maksimal 2 Core, dan RAM DDR3, hasil akhir otomatis Perlu Diganti karena platform sudah tidak layak di-upgrade.</li>
          <li>Data kosong atau tidak dikenali tidak otomatis dianggap Layak.</li>
          <li>GPU dan OS tidak menentukan kategori hardware.</li>
        </ul>
      </section>
    `;
  }

  // =======================================================
  // FILTER EVALUASI
  // =======================================================

  function renderSelect(label, key, options) {
    return `
      <label class="inventory-form-field">
        <span>${esc(label)}</span>

        <select
          class="inventory-input"
          data-evaluation-filter="${key}"
        >
          ${options.map(option => `
            <option
              value="${option.value}"
              ${state.filters[key] === option.value ? "selected" : ""}
            >
              ${esc(option.label)}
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
      { value: "critical", label: "Perlu Diganti" },
      { value: "attention", label: "Perlu Diperhatikan" },
      { value: "safe", label: "Layak" }
    ];

    const cpuOptions = [
      { value: "all", label: "Semua Kelas Prosesor" },
      { value: "attention", label: "i3 / Ryzen 3" },
      { value: "safe", label: "i5 / i7 / i9 / Ryzen 5 / 7 / 9" }
    ];

    const storageOptions = [
      { value: "all", label: "Semua Storage" },
      { value: "critical", label: "HDD saja" },
      { value: "attention", label: "SSD" },
      { value: "safe", label: "NVMe" }
    ];

    const coreOptions = [
      { value: "all", label: "Semua Core" },
      { value: "critical", label: "1 core" },
      { value: "attention", label: "2–3 core" },
      { value: "safe", label: "4 core ke atas" }
    ];

    const threadOptions = [
      { value: "all", label: "Semua Thread" },
      { value: "critical", label: "4 ke bawah" },
      { value: "attention", label: "5–11" },
      { value: "safe", label: "12 ke atas" }
    ];

    return `
      <section class="glass-card evaluation-filter-panel">
        <div class="card-heading">
          <h3>Kriteria Evaluasi</h3>
          <p>
            Pilih kriteria terlebih dahulu. Data baru diproses setelah tombol Proses Evaluasi ditekan.
          </p>
        </div>

        <div class="inventory-form-grid">
          ${renderSelect("Jenis Perangkat", "type", typeOptions)}
          ${renderSelect("Kategori Hasil", "category", categoryOptions)}
          ${renderSelect("Usia Pakai", "age", ageOptions)}
          ${renderSelect("RAM", "ram", ramOptions)}
          ${renderSelect("Storage", "storage", storageOptions)}
          ${renderSelect("Core", "core", coreOptions)}
          ${renderSelect("Thread", "thread", threadOptions)}
          ${renderSelect("Kelas Prosesor", "cpu", cpuOptions)}
        </div>

        <div class="inventory-form-footer">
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
        <div class="section-heading">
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
            <div class="empty-state">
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
          <div class="card-heading">
            <h3>Akses Admin diperlukan</h3>
            <p>Riwayat maintenance hanya tersedia untuk Admin.</p>
          </div>
        </section>
      `;
    }

    const isComputer = type === "computers";
    const result = getRepairRecommendations(type);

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
            <strong>${result.totalRepair}</strong>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon teal">
            ${icon("monitor")}
          </div>

          <div class="stat-info">
            <span>Total Perawatan Tercatat</span>
            <strong>${result.totalMaintenance}</strong>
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
        <div class="card-heading">
          <h3>Catatan Riwayat Maintenance</h3>
        </div>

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
          <div class="card-heading">
            <h3>Akses Admin diperlukan</h3>
            <p>Riwayat maintenance hanya tersedia untuk Admin.</p>
          </div>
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
        <section class="page-placeholder evaluation-empty">
          <div class="placeholder-icon">
            ${icon("monitor")}
          </div>

          <strong>Evaluasi Belum Diproses</strong>

          <p>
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
          <section class="glass-card evaluation-view-panel">
            <div class="card-heading">
              <h3>Tampilan Evaluasi</h3>
              <p>
                Pilih evaluasi hardware atau riwayat maintenance.
              </p>
            </div>

            <div class="evaluation-view-actions">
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
              <label class="inventory-form-field">
                <span>Jenis Perangkat</span>

                <select
                  class="inventory-input"
                  id="repairDeviceType"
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
            <div class="empty-state">
              Pilihan berubah. Tekan Proses Evaluasi untuk
              menampilkan hasil terbaru.
            </div>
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

    if (!admin && typeof api.getPublic !== "function") {
      throw new Error("API publik tidak tersedia.");
    }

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
