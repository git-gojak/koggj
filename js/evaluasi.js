
/* =========================================================
   GOJAK TECHOPS — EVALUASI PERANGKAT
   Evaluasi Hardware Komputer, Printer, dan Maintenance

   - Evaluasi komputer: Publik dan Admin.
   - Evaluasi printer: Publik dan Admin.
   - Riwayat maintenance: Admin saja.
   - Komputer: 6 kriteria hardware.
   - Printer: usia FTP dan jumlah perbaikan.
   - Hasil evaluasi komputer dan printer diproses terpisah.
   - Tidak mengubah database.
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
    maintenanceAvailable: false,

    view: "hardware",
    loading: false,
    loaded: false,
    computerProcessed: false,
    printerProcessed: false,
    lastUpdated: null,

    filters: {
      computerCategory: "all",
      computerAge: "all",
      computerRam: "all",
      computerStorage: "all",
      computerCore: "all",
      computerThread: "all",
      computerCpu: "all",

      printerCategory: "all",
      printerAge: "all",
      printerRepair: "all",

      type: "all"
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

  // Menghitung usia berdasarkan tanggal FTP.
  function getPrinterAge(value) {
    const date = parseDate(value);

    if (!date || date > new Date()) {
      return null;
    }

    const today = new Date();

    let age = today.getFullYear() - date.getFullYear();

    const birthdayThisYear = new Date(
      today.getFullYear(),
      date.getMonth(),
      date.getDate()
    );

    if (today < birthdayThisYear) {
      age--;
    }

    return age >= 0 ? age : null;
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

    if (ddr === "DDR3") {
      return result(
        "critical",
        `RAM ${ram} GB menggunakan DDR3.`,
        { value: ram, ddr }
      );
    }

    if (ram < 4) {
      return result(
        "critical",
        `RAM ${ram} GB masih terlalu kecil.`,
        { value: ram, ddr }
      );
    }

    if (ddr === "DDR4") {
      if (ram <= 8) {
        return result(
          "attention",
          `RAM DDR4 ${ram} GB perlu ditingkatkan.`,
          { value: ram, ddr }
        );
      }

      return result("safe", "", { value: ram, ddr });
    }

    if (ddr === "DDR5") {
      if (ram <= 7) {
        return result(
          "attention",
          `RAM DDR5 ${ram} GB masih perlu diperhatikan.`,
          { value: ram, ddr }
        );
      }

      return result("safe", "", { value: ram, ddr });
    }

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

    let match = cpu.match(
      /\bCORE\s*I([3579])\b|\bI([3579])[-\s]?\d{4,5}\b/
    );

    if (match) {
      return Number(match[1] || match[2]);
    }

    match = cpu.match(/\bRYZEN\s*([3579])\b/);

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

    return result("safe", "", { cpuClass });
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

    return result("safe", "", { value: core });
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

    return result("safe", "", { value: thread });
  }

  // =======================================================
  // EVALUASI USIA KOMPUTER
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

    return result("safe", "", { age });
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

    // Jika seri, pilih kategori yang lebih buruk.
    if (counts.replacement === maxVotes) {
      return { category: "replacement", counts };
    }

    if (counts.attention === maxVotes) {
      return { category: "attention", counts };
    }

    return { category: "suitable", counts };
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

    const majority = determineMajority(components);

    // Pengecualian platform lama:
    // Usia minimal 9 tahun, Core i3/Ryzen 3,
    // maksimal 2 Core, dan RAM DDR3.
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
      age,
      ram: components.ram.value,
      core,
      thread: components.thread.value,
      platformNotUpgradeable,
      components,
      reasons
    };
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

  // =======================================================
  // EVALUASI PRINTER
  // =======================================================

  function evaluatePrinter(row) {
    const age = getPrinterAge(row.ftp);
    const history = getHistory("printers", row.serial);

    let ageResult;

    if (age === null) {
      ageResult = result(
        "attention",
        "Usia printer belum dapat dihitung karena tanggal FTP belum tersedia.",
        { age: null }
      );
    } else if (age >= 9) {
      ageResult = result(
        "critical",
        `Usia printer ${age} tahun.`,
        { age }
      );
    } else if (age >= 6) {
      ageResult = result(
        "attention",
        `Usia printer ${age} tahun.`,
        { age }
      );
    } else {
      ageResult = result("safe", "", { age });
    }

    let repairResult;

    if (!state.maintenanceAvailable) {
      repairResult = result(
        "attention",
        "Riwayat perbaikan belum tersedia sehingga frekuensi perbaikan belum dapat dihitung.",
        { value: null }
      );
    } else if (!serialKey(row.serial)) {
      repairResult = result(
        "attention",
        "Serial printer kosong sehingga riwayat perbaikan tidak dapat dicocokkan.",
        { value: null }
      );
    } else if (history.repair >= 4) {
      repairResult = result(
        "critical",
        `Printer sudah mengalami ${history.repair} kali perbaikan.`,
        { value: history.repair }
      );
    } else if (history.repair >= 2) {
      repairResult = result(
        "attention",
        `Printer sudah mengalami ${history.repair} kali perbaikan.`,
        { value: history.repair }
      );
    } else {
      repairResult = result(
        "safe",
        "",
        { value: history.repair }
      );
    }

    const components = {
      age: ageResult,
      repair: repairResult
    };

    const majority = determineMajority(components);

    const reasons = Object.values(components)
      .filter(item => item.reason)
      .map(item => item.reason);

    return {
      category: majority.category,
      counts: majority.counts,
      age,
      repair: repairResult.value,
      history,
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

  function sortPrinters(a, b) {
    const ageA = a.age ?? -1;
    const ageB = b.age ?? -1;

    if (ageA !== ageB) return ageB - ageA;

    return (b.repair ?? -1) - (a.repair ?? -1);
  }

  function getComputerResults() {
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

  function getPrinterResults() {
    const evaluated = state.printers.map(row => ({
      row,
      ...evaluatePrinter(row)
    }));

    return {
      all: evaluated,
      replacement: evaluated
        .filter(item => item.category === "replacement")
        .sort(sortPrinters),
      attention: evaluated
        .filter(item => item.category === "attention")
        .sort(sortPrinters),
      suitable: evaluated
        .filter(item => item.category === "suitable")
        .sort(sortPrinters)
    };
  }

  // =======================================================
  // FILTER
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

    if (key === "ram" || key === "storage" || key === "cpu") {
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

    if (key === "repair") {
      const value = component.value;

      if (value === null) return false;
      if (filter === "critical") return value >= 4;
      if (filter === "attention") {
        return value >= 2 && value <= 3;
      }
      if (filter === "safe") return value <= 1;

      return false;
    }

    return true;
  }

  function getFilteredComputers() {
    const filters = state.filters;

    return getComputerResults().all
      .filter(item => {
        if (
          filters.computerCategory !== "all" &&
          item.category !== filters.computerCategory
        ) {
          return false;
        }

        return (
          matchesComponentFilter(item, "age", filters.computerAge) &&
          matchesComponentFilter(item, "ram", filters.computerRam) &&
          matchesComponentFilter(item, "storage", filters.computerStorage) &&
          matchesComponentFilter(item, "core", filters.computerCore) &&
          matchesComponentFilter(item, "thread", filters.computerThread) &&
          matchesComponentFilter(item, "cpu", filters.computerCpu)
        );
      })
      .sort(sortHardware);
  }

  function getFilteredPrinters() {
    const filters = state.filters;

    return getPrinterResults().all
      .filter(item => {
        if (
          filters.printerCategory !== "all" &&
          item.category !== filters.printerCategory
        ) {
          return false;
        }

        return (
          matchesComponentFilter(item, "age", filters.printerAge) &&
          matchesComponentFilter(item, "repair", filters.printerRepair)
        );
      })
      .sort(sortPrinters);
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
        ${renderSpecField("Usia Pakai", formatAge(age), "tahun")}
      </div>
    `;
  }

  function printerSpecification(row, age) {
    return `
      <div class="inventory-detail-grid">
        ${renderSpecField("Model", row.model, "model")}
        ${renderSpecField("Merek", row.merek, "merek")}
        ${renderSpecField("Jenis Tinta", row.tinta, "tinta")}
        ${renderSpecField("Tanggal FTP", formatDate(row.ftp), "ftp")}
        ${renderSpecField("Usia Printer", formatAge(age), "tahun")}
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

  function renderComputerCard(item, index) {
    const row = item.row;

    return `
      <article class="glass-card evaluation-device-card">
        <div class="evaluation-card-top">
          <span class="evaluation-number">
            PRIORITAS ${index + 1}
          </span>

          <span class="evaluation-badge ${categoryClass(item.category)}">
            ${categoryLabel(item.category)}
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
              Layak: ${item.counts.suitable},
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

  function renderPrinterCard(item, index) {
    const row = item.row;

    return `
      <article class="glass-card evaluation-device-card">
        <div class="evaluation-card-top">
          <span class="evaluation-number">
            PRIORITAS ${index + 1}
          </span>

          <span class="evaluation-badge ${categoryClass(item.category)}">
            ${categoryLabel(item.category)}
          </span>
        </div>

        <div class="evaluation-device-heading">
          <div>
            <h4>${esc(deviceName(row, "printers"))}</h4>

            <small>
              Serial: ${esc(row.serial || "Tidak tersedia")}
            </small>
          </div>
        </div>

        ${printerSpecification(row, item.age)}

        <details class="evaluation-detail">
          <summary>Alasan Evaluasi</summary>

          <div class="evaluation-reasons">
            <p>
              Layak: ${item.counts.suitable},
              Perlu Diperhatikan: ${item.counts.attention},
              Perlu Diganti: ${item.counts.replacement}.
            </p>

            <p>
              Jumlah perbaikan:
              ${item.repair === null
                ? "Belum tersedia"
                : `${item.repair} kali`}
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
  // RINGKASAN
  // =======================================================

  function renderSummary(type) {
    const data = type === "computers"
      ? getComputerResults()
      : getPrinterResults();

    const total = type === "computers"
      ? state.computers.length
      : state.printers.length;

    return `
      <div class="dashboard-grid">
        <article class="stat-card">
          <div class="stat-icon blue">
            ${icon(type === "computers" ? "komputer" : "printer")}
          </div>
          <div class="stat-info">
            <span>Total ${type === "computers" ? "Komputer" : "Printer"}</span>
            <strong>${total}</strong>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon green">
            ${icon("check")}
          </div>
          <div class="stat-info">
            <span>Layak</span>
            <strong>${data.suitable.length}</strong>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon teal">
            ${icon("monitor")}
          </div>
          <div class="stat-info">
            <span>Perlu Diperhatikan</span>
            <strong>${data.attention.length}</strong>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon purple">
            ${icon("history")}
          </div>
          <div class="stat-info">
            <span>Perlu Diganti</span>
            <strong>${data.replacement.length}</strong>
          </div>
        </article>
      </div>
    `;
  }

  // =======================================================
  // DROPDOWN FILTER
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

  function categoryOptions() {
    return [
      { value: "all", label: "Semua Kategori" },
      { value: "suitable", label: "Layak" },
      { value: "attention", label: "Perlu Diperhatikan" },
      { value: "replacement", label: "Perlu Diganti" }
    ];
  }

  function statusOptions() {
    return [
      { value: "all", label: "Semua Status" },
      { value: "critical", label: "Perlu Diganti" },
      { value: "attention", label: "Perlu Diperhatikan" },
      { value: "safe", label: "Layak" }
    ];
  }

  // =======================================================
  // PANEL FILTER KOMPUTER
  // =======================================================

  function renderComputerPanel() {
    const ageOptions = [
      { value: "all", label: "Semua Usia" },
      { value: "0-8", label: "0–8 tahun" },
      { value: "9-12", label: "9–12 tahun" },
      { value: "13+", label: "13 tahun ke atas" }
    ];

    const cpuOptions = [
      { value: "all", label: "Semua Kelas Prosesor" },
      { value: "attention", label: "i3 / Ryzen 3" },
      { value: "safe", label: "i5 / i7 / i9 / Ryzen 5 / 7 / 9" }
    ];

    return `
      <section class="glass-card">
        <div class="card-heading">
          <h3>${icon("komputer")} Evaluasi Komputer</h3>
          <p>Evaluasi menggunakan enam kriteria hardware.</p>
        </div>

        <div class="inventory-form-grid">
          ${renderSelect("Kategori Hasil", "computerCategory", categoryOptions())}
          ${renderSelect("Usia Pakai", "computerAge", ageOptions)}
          ${renderSelect("RAM", "computerRam", statusOptions())}
          ${renderSelect("Storage", "computerStorage", statusOptions())}
          ${renderSelect("Core", "computerCore", statusOptions())}
          ${renderSelect("Thread", "computerThread", statusOptions())}
          ${renderSelect("Kelas Prosesor", "computerCpu", cpuOptions)}
        </div>

        <div class="inventory-form-footer">
          <button
            type="button"
            class="inventory-button"
            id="computerReset"
          >
            Reset
          </button>

          <button
            type="button"
            class="inventory-button inventory-primary"
            id="computerProcess"
          >
            ${icon("check")} Proses Evaluasi Komputer
          </button>
        </div>

        <div id="computerResults">
          ${renderComputerResultsArea()}
        </div>
      </section>
    `;
  }

  // =======================================================
  // PANEL FILTER PRINTER
  // =======================================================

  function renderPrinterPanel() {
    const ageOptions = [
      { value: "all", label: "Semua Usia" },
      { value: "0-8", label: "0–5 tahun" },
      { value: "9-12", label: "6–8 tahun" },
      { value: "13+", label: "9 tahun ke atas" }
    ];

    const repairOptions = [
      { value: "all", label: "Semua Jumlah Perbaikan" },
      { value: "safe", label: "0–1 kali" },
      { value: "attention", label: "2–3 kali" },
      { value: "critical", label: "4 kali ke atas" }
    ];

    return `
      <section class="glass-card">
        <div class="card-heading">
          <h3>${icon("printer")} Evaluasi Printer</h3>
          <p>Evaluasi berdasarkan usia printer dan jumlah perbaikan.</p>
        </div>

        <div class="inventory-form-grid">
          ${renderSelect("Kategori Hasil", "printerCategory", categoryOptions())}
          ${renderSelect("Usia Printer", "printerAge", ageOptions)}
          ${renderSelect("Jumlah Perbaikan", "printerRepair", repairOptions)}
        </div>

        <div class="inventory-form-footer">
          <button
            type="button"
            class="inventory-button"
            id="printerReset"
          >
            Reset
          </button>

          <button
            type="button"
            class="inventory-button inventory-primary"
            id="printerProcess"
          >
            ${icon("check")} Proses Evaluasi Printer
          </button>
        </div>

        <div id="printerResults">
          ${renderPrinterResultsArea()}
        </div>
      </section>
    `;
  }

  // =======================================================
  // HASIL KOMPUTER
  // =======================================================

  function renderComputerResultsArea() {
    if (!state.computerProcessed) {
      return `
        <div class="page-placeholder evaluation-empty">
          <div class="placeholder-icon">
            ${icon("monitor")}
          </div>

          <strong>Evaluasi Komputer Belum Diproses</strong>

          <p>
            Atur filter jika diperlukan, kemudian tekan
            Proses Evaluasi Komputer.
          </p>
        </div>
      `;
    }

    const items = getFilteredComputers();

    return `
      ${renderSummary("computers")}

      <section class="evaluation-category">
        <div class="section-heading">
          <div>
            <h3>Hasil Evaluasi Komputer</h3>
            <p>Hasil berdasarkan enam kriteria hardware.</p>
          </div>

          <span class="evaluation-count">
            ${items.length} perangkat
          </span>
        </div>

        ${items.length
          ? items.map((item, index) =>
              renderComputerCard(item, index)
            ).join("")
          : `
            <div class="empty-state">
              Tidak ada komputer yang sesuai dengan filter.
            </div>
          `
        }
      </section>

      ${renderComputerNotes()}
    `;
  }

  // =======================================================
  // HASIL PRINTER
  // =======================================================

  function renderPrinterResultsArea() {
    if (!state.printerProcessed) {
      return `
        <div class="page-placeholder evaluation-empty">
          <div class="placeholder-icon">
            ${icon("printer")}
          </div>

          <strong>Evaluasi Printer Belum Diproses</strong>

          <p>
            Atur filter jika diperlukan, kemudian tekan
            Proses Evaluasi Printer.
          </p>
        </div>
      `;
    }

    const items = getFilteredPrinters();

    return `
      ${renderSummary("printers")}

      <section class="evaluation-category">
        <div class="section-heading">
          <div>
            <h3>Hasil Evaluasi Printer</h3>
            <p>Hasil berdasarkan usia dan jumlah perbaikan.</p>
          </div>

          <span class="evaluation-count">
            ${items.length} printer
          </span>
        </div>

        ${items.length
          ? items.map((item, index) =>
              renderPrinterCard(item, index)
            ).join("")
          : `
            <div class="empty-state">
              Tidak ada printer yang sesuai dengan filter.
            </div>
          `
        }
      </section>

      ${renderPrinterNotes()}
    `;
  }

  // =======================================================
  // CATATAN EVALUASI
  // =======================================================

  function renderComputerNotes() {
    return `
      <section class="evaluation-notes">
        <div class="card-heading">
          <h3>Dasar Evaluasi Komputer</h3>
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
          <li>Jika terjadi seri, dipilih kategori yang lebih buruk.</li>
          <li>Jika usia minimal 9 tahun, prosesor Core i3 atau Ryzen 3, maksimal 2 Core, dan RAM DDR3, hasil otomatis Perlu Diganti.</li>
          <li>Data kosong atau tidak dikenali tidak otomatis dianggap Layak.</li>
          <li>GPU dan OS tidak menentukan kategori hardware.</li>
        </ul>
      </section>
    `;
  }

  function renderPrinterNotes() {
    return `
      <section class="evaluation-notes">
        <div class="card-heading">
          <h3>Dasar Evaluasi Printer</h3>
        </div>

        <ul>
          <li>Usia 0–5 tahun: Layak.</li>
          <li>Usia 6–8 tahun: Perlu Diperhatikan.</li>
          <li>Usia 9 tahun ke atas: Perlu Diganti.</li>
          <li>Perbaikan 0–1 kali: Layak.</li>
          <li>Perbaikan 2–3 kali: Perlu Diperhatikan.</li>
          <li>Perbaikan 4 kali ke atas: Perlu Diganti.</li>
          <li>Usia dihitung berdasarkan tanggal FTP.</li>
          <li>Jumlah perbaikan dihitung dari riwayat Maintenance berdasarkan serial printer.</li>
          <li>Perawatan rutin tidak dihitung sebagai perbaikan.</li>
          <li>Hasil akhir menggunakan suara terbanyak dari dua kriteria.</li>
          <li>Jika hasil seri, dipilih kategori yang lebih buruk.</li>
        </ul>
      </section>
    `;
  }

  // =======================================================
  // RIWAYAT MAINTENANCE — ADMIN
  // =======================================================

  function getRepairRecommendations(type) {
    const devices = state[type];

    const evaluated = devices.map(row => ({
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

    return `
      <article class="glass-card evaluation-device-card">
        <div class="evaluation-device-heading">
          <div>
            <span class="evaluation-number">Data ${index + 1}</span>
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
            ${needsReview ? "Perlu Ditinjau" : "Ada Riwayat Perbaikan"}
          </span>
        </div>

        ${type === "computers"
          ? computerSpecification(row, getComputerAge(row.tahun))
          : printerSpecification(row, getPrinterAge(row.ftp))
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
    const isComputer = type === "computers";
    const data = getRepairRecommendations(type);

    return `
      <div class="dashboard-grid">
        <article class="stat-card">
          <div class="stat-icon blue">
            ${icon(isComputer ? "komputer" : "printer")}
          </div>
          <div class="stat-info">
            <span>Perangkat dengan Catatan Perbaikan</span>
            <strong>${data.withRepair.length}</strong>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon purple">
            ${icon("history")}
          </div>
          <div class="stat-info">
            <span>Total Perbaikan Tercatat</span>
            <strong>${data.totalRepair}</strong>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon teal">
            ${icon("monitor")}
          </div>
          <div class="stat-info">
            <span>Total Perawatan Tercatat</span>
            <strong>${data.totalMaintenance}</strong>
          </div>
        </article>
      </div>

      ${renderRepairCategory(
        "Kondisi Terakhir Perlu Ditinjau",
        "Perangkat dengan kondisi terakhir Rusak atau Perlu Perhatian.",
        data.needsReview,
        type
      )}

      ${renderRepairCategory(
        "Ada Riwayat Perbaikan",
        "Daftar perangkat yang memiliki catatan Perbaikan.",
        data.withRepair,
        type
      )}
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
  // TAMPILAN UTAMA
  // =======================================================

  function renderResultsArea() {
    if (state.view === "repair") {
      return renderRepairPage();
    }

    return `
      <div class="inventory-form-grid">
        ${renderComputerPanel()}
        ${renderPrinterPanel()}
      </div>
    `;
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
          <button
            type="button"
            class="inventory-button inventory-primary"
            id="evaluationRefresh"
            ${state.loading ? "disabled" : ""}
          >
            ${state.loading ? "Memuat..." : "Perbarui"}
          </button>
        </div>

        ${isAdmin() ? `
          <section class="glass-card evaluation-view-panel">
            <div class="card-heading">
              <h3>Tampilan Evaluasi</h3>
              <p>Pilih evaluasi perangkat atau riwayat maintenance.</p>
            </div>

            <div class="evaluation-view-actions">
              <button
                type="button"
                class="inventory-button ${state.view === "hardware" ? "inventory-primary" : ""}"
                data-view="hardware"
              >
                ${icon("monitor")} Evaluasi Perangkat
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

        ${state.view === "repair" ? `
          <section class="glass-card">
            <label class="inventory-form-field">
              <span>Jenis Perangkat</span>
              <select class="inventory-input" id="repairDeviceType">
                <option value="all" ${state.filters.type === "all" ? "selected" : ""}>Semua Perangkat</option>
                <option value="computers" ${state.filters.type === "computers" ? "selected" : ""}>Komputer</option>
                <option value="printers" ${state.filters.type === "printers" ? "selected" : ""}>Printer</option>
              </select>
            </label>
          </section>
        ` : ""}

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
        render();
      });
    });

    root.querySelectorAll("[data-evaluation-filter]").forEach(select => {
      select.addEventListener("change", () => {
        const key = select.dataset.evaluationFilter;

        state.filters[key] = select.value;

        if (key.startsWith("computer")) {
          state.computerProcessed = false;

          const results = $("#computerResults");

          if (results) {
            results.innerHTML = renderComputerResultsArea();
          }
        }

        if (key.startsWith("printer")) {
          state.printerProcessed = false;

          const results = $("#printerResults");

          if (results) {
            results.innerHTML = renderPrinterResultsArea();
          }
        }

        bindEvents();
      });
    });

    $("#computerProcess")?.addEventListener("click", () => {
      state.computerProcessed = true;

      const results = $("#computerResults");

      if (results) {
        results.innerHTML = renderComputerResultsArea();
      }
    });

    $("#printerProcess")?.addEventListener("click", () => {
      state.printerProcessed = true;

      const results = $("#printerResults");

      if (results) {
        results.innerHTML = renderPrinterResultsArea();
      }
    });

    $("#computerReset")?.addEventListener("click", () => {
      state.filters.computerCategory = "all";
      state.filters.computerAge = "all";
      state.filters.computerRam = "all";
      state.filters.computerStorage = "all";
      state.filters.computerCore = "all";
      state.filters.computerThread = "all";
      state.filters.computerCpu = "all";

      state.computerProcessed = false;
      render();
    });

    $("#printerReset")?.addEventListener("click", () => {
      state.filters.printerCategory = "all";
      state.filters.printerAge = "all";
      state.filters.printerRepair = "all";

      state.printerProcessed = false;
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

    // Maintenance dibaca untuk menghitung frekuensi perbaikan.
    // Tampilan riwayatnya tetap khusus Admin.
    state.maintenanceAvailable = false;
    state.maintenance = [];

    try {
      const maintenance = await getData("maintenance.list");

      state.maintenance = normalizeArray(maintenance);
      state.maintenanceAvailable = true;
    } catch (error) {
      console.warn(
        "Evaluasi: data maintenance belum tersedia.",
        error
      );

      state.maintenance = [];
      state.maintenanceAvailable = false;
    }

    if (!admin) {
      state.view = "hardware";
    }

    state.computerProcessed = false;
    state.printerProcessed = false;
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
      "Sedang membaca data komputer, printer, dan riwayat perbaikan..."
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
      state.maintenanceAvailable = false;

      state.computerProcessed = false;
      state.printerProcessed = false;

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
