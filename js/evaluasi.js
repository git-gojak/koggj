/* =========================================================
   GOJAK TECHOPS — EVALUASI PERANGKAT
   Evaluasi Hardware dan Riwayat Perbaikan

   Akses:
   - Evaluasi hardware: Publik dan Admin.
   - Riwayat perbaikan: Admin saja.
   - Publik menggunakan API getPublic().
   - Admin menggunakan API get().
   - Read-only, tidak mengubah database.

   Kriteria komputer:
   RAM:
     < 8 GB        : Kritis
     8 - 12 GB     : Perhatian
     > 12 GB       : Aman

   Storage:
     HDD saja      : Kritis
     SSD            : Perhatian
     NVMe           : Aman
     Multi-drive    : Prioritas NVMe > SSD > HDD

   Core:
     <= 2          : Kritis
     3 - 5         : Perhatian
     >= 6          : Aman

   Thread:
     <= 4          : Kritis
     5 - 11        : Perhatian
     >= 12         : Aman

   Usia:
     0 - 6 tahun   : Aman
     7 - 9 tahun   : Perhatian
     >= 10 tahun   : Perlu penggantian

   Prioritas:
     Kritis / usia >= 10 tahun : PERLU DIGANTI
     Perhatian                 : PERLU DIPERHATIKAN
     Semua aman                 : LAYAK

   Riwayat maintenance tidak memengaruhi evaluasi hardware.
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
    type: "all",
    profile: "basic",
    filterOpen: false,
    draft: {
      view: "hardware",
      type: "all",
      profile: "basic"
    },
    loading: false,
    loaded: false,
    lastUpdated: null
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

  function normalizeText(value) {
    return String(value ?? "").trim().toLowerCase();
  }

  function serialKey(value) {
    return String(value ?? "").trim().toUpperCase();
  }

  function numberValue(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const match = String(value)
      .replace(",", ".")
      .match(/\d+(\.\d+)?/);

    return match ? Number(match[0]) : null;
  }

  // =======================================================
  // TAHUN DAN USIA PERANGKAT
  // =======================================================

  function getComputerAge(value) {
    const year = Number(String(value ?? "").trim());
    const currentYear = new Date().getFullYear();

    if (
      !Number.isInteger(year) ||
      year < 1900 ||
      year > currentYear
    ) {
      return null;
    }

    return currentYear - year;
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
  // IDENTIFIKASI MAINTENANCE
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
        latestDate: null,
        matched: false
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
        : null,

      matched: true
    };
  }

  // =======================================================
  // EVALUASI SATU KOMPONEN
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

    if (ram < 8) {
      return {
        status: "critical",
        value: ram,
        reason: `RAM ${ram} GB masih terbatas dan perlu ditingkatkan.`
      };
    }

    if (ram <= 12) {
      return {
        status: "attention",
        value: ram,
        reason: `RAM ${ram} GB cukup untuk kebutuhan dasar, tetapi masih perlu diperhatikan.`
      };
    }

    return {
      status: "safe",
      value: ram,
      reason: ""
    };
  }

  function evaluateStorage(value) {
    const storage = normalizeText(value);

    if (!storage) {
      return {
        status: "attention",
        reason: "Jenis storage belum tercatat."
      };
    }

    // Prioritas media penyimpanan: NVMe > SSD > HDD.
    // HDD tambahan tidak membuat status kritis jika tersedia SSD/NVMe.
    if (/\bnvme\b/.test(storage)) {
      return {
        status: "safe",
        reason: "Tersedia NVMe; media ini menjadi acuan penilaian storage."
      };
    }

    if (/\bssd\b|solid.?state/.test(storage)) {
      return {
        status: "attention",
        reason: "Storage menggunakan SSD. Masih layak, tetapi belum masuk kategori NVMe."
      };
    }

    if (/\bhdd\b|hard.?disk/.test(storage)) {
      return {
        status: "critical",
        reason: "Storage hanya terdeteksi HDD tanpa SSD atau NVMe."
      };
    }

    return {
      status: "attention",
      reason: `Jenis storage "${value}" belum dapat dipastikan.`
    };
  }

  function evaluateCore(value) {
    const core = numberValue(value);

    if (core === null) {
      return {
        status: "attention",
        value: null,
        reason: "Jumlah core belum tercatat."
      };
    }

    if (core <= 2) {
      return {
        status: "critical",
        value: core,
        reason: `Processor hanya memiliki ${core} core.`
      };
    }

    if (core <= 5) {
      return {
        status: "attention",
        value: core,
        reason: `${core} core masih perlu diperhatikan untuk multitasking.`
      };
    }

    return {
      status: "safe",
      value: core,
      reason: ""
    };
  }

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

function evaluateAge(year) {
  const age = getComputerAge(year);

  if (age === null) {
    return {
      status: "attention",
      age: null,
      reason: "Tahun pengadaan belum valid sehingga usia perangkat belum dapat dihitung."
    };
  }

  if (age >= 10) {
    return {
      status: "critical",
      age,
      reason: `Usia perangkat ${age} tahun. Perlu diprioritaskan untuk peremajaan.`
    };
  }

  if (age >= 7) {
    return {
      status: "attention",
      age,
      reason: `Usia perangkat ${age} tahun. Perlu dipantau dan direncanakan peremajaannya.`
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

    const components = {
      ram,
      storage,
      core,
      thread,
      age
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
  // URUTAN PRIORITAS HARDWARE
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
  // EVALUASI RIWAYAT PERBAIKAN
  // =======================================================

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
  // IDENTITAS PERANGKAT
  // =======================================================

  function deviceName(row, type) {
    return type === "computers"
      ? row.komputer || "Komputer tanpa nama"
      : row.unit || "Unit printer tanpa nama";
  }

  // =======================================================
  // FIELD SPESIFIKASI
  // =======================================================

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

        ${renderSpecField(
          "Core / Thread",
          `${row.core || "-"} / ${row.thread || "-"}`,
          "core"
        )}

        ${renderSpecField("RAM", row.ram, "ram")}
        ${renderSpecField("Storage", row.storage, "storage")}
        ${renderSpecField("Sistem Operasi", row.os, "os")}
        ${renderSpecField("Tahun Pengadaan", row.tahun, "tahun")}

        ${renderSpecField(
          "Usia Perangkat",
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
  // TAMPILAN RIWAYAT MAINTENANCE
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

  // =======================================================
  // KARTU HARDWARE KOMPUTER
  // =======================================================

  function renderHardwareCard(item, index, category) {
    const row = item.row;

    const isReplacement = category === "replacement";
    const isSuitable = category === "suitable";

    const label = isReplacement
      ? "Perlu Penggantian"
      : isSuitable
        ? "Layak"
        : "Perlu Perhatian";

    const color = isReplacement
      ? "var(--red)"
      : isSuitable
        ? "var(--green)"
        : "var(--yellow)";

    const background = isReplacement
      ? "rgba(240,100,100,.10)"
      : isSuitable
        ? "rgba(80,190,120,.10)"
        : "rgba(242,189,75,.10)";

    return `
      <article
        class="glass-card evaluation-device-card"
        style="min-width:0;overflow:hidden;"
      >
        <div style="
          display:flex;
          flex-direction:column;
          gap:10px;
          min-width:0;
        ">
          <div style="
            display:flex;
            align-items:center;
            justify-content:space-between;
            flex-wrap:wrap;
            gap:7px;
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
              gap:6px;
              max-width:100%;
              padding:6px 10px;
              border:1px solid ${color};
              border-radius:20px;
              background:${background};
              color:${color};
              font-size:10px;
              font-weight:700;
              line-height:1.4;
              white-space:normal;
              overflow-wrap:anywhere;
              text-align:center;
            ">
              ${icon(isReplacement ? "history" : "monitor")}
              ${label}
            </span>
          </div>

          <div style="min-width:0;">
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
              overflow-wrap:anywhere;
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

  function renderPrinterHardwareCard(row, index) {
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
  // KARTU RIWAYAT PERBAIKAN
  // =======================================================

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

          <span class="evaluation-badge ${
            needsReview ? "evaluation-yellow" : ""
          }">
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

  // =======================================================
  // KATEGORI HARDWARE
  // =======================================================

  function renderHardwareCategory(
    title,
    description,
    items,
    category
  ) {
    const dotClass = {
      replacement: "evaluation-dot-red",
      attention: "evaluation-dot-yellow",
      suitable: "evaluation-dot-green"
    }[category] || "";

    return `
      <section class="evaluation-category">
        <div class="evaluation-category-heading">
          <div>
            <h3>
              <span class="evaluation-dot ${dotClass}"></span>
              ${title}
            </h3>
            <p>${description}</p>
          </div>

          <span class="evaluation-count">
            ${items.length} perangkat
          </span>
        </div>

        ${items.length
          ? items.map((item, index) =>
              renderHardwareCard(item, index, category)
            ).join("")
          : `
            <div class="glass-card evaluation-empty">
              Tidak ada perangkat dalam kategori ini.
            </div>
          `
        }
      </section>
    `;
  }

  // =======================================================
  // KATEGORI PRINTER
  // =======================================================

  function renderPrinterHardwarePage() {
    return `
      <section class="evaluation-category">
        <div class="evaluation-category-heading">
          <div>
            <h3>Daftar Printer</h3>
            <p>Identitas printer yang terdaftar dalam inventaris.</p>
          </div>

          <span class="evaluation-count">
            ${state.printers.length} printer
          </span>
        </div>

        ${state.printers.length
          ? state.printers.map((row, index) =>
              renderPrinterHardwareCard(row, index)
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
  // KATEGORI RIWAYAT PERBAIKAN
  // =======================================================

  function renderRepairCategory(
    title,
    description,
    items,
    type
  ) {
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

  // =======================================================
  // HALAMAN HARDWARE KOMPUTER
  // =======================================================

  function renderComputerHardwarePage() {
    const result = getHardwareRecommendations();

    return `
      <div class="dashboard-grid">
        <article class="stat-card">
          <div class="stat-icon blue">
            ${icon("komputer")}
          </div>

          <div class="stat-info">
            <span>Total Komputer Aktif</span>
            <strong>${state.computers.length}</strong>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon purple">
            ${icon("history")}
          </div>

          <div class="stat-info">
            <span>Perlu Penggantian</span>
            <strong>${result.replacement.length}</strong>
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-icon teal">
            ${icon("monitor")}
          </div>

          <div class="stat-info">
            <span>Perlu Perhatian</span>
            <strong>${result.attention.length}</strong>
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
      </div>

      ${renderHardwareCategory(
        "Perlu Penggantian",
        "Perangkat dengan komponen kritis atau usia penggunaan 10 tahun ke atas.",
        result.replacement,
        "replacement"
      )}

      ${renderHardwareCategory(
        "Perlu Perhatian",
        "Perangkat dengan spesifikasi terbatas, data belum lengkap, atau usia penggunaan 6–9 tahun.",
        result.attention,
        "attention"
      )}

      ${renderHardwareCategory(
        "Layak",
        "Perangkat yang memenuhi seluruh kriteria evaluasi.",
        result.suitable,
        "suitable"
      )}

      <section class="glass-card evaluation-notes">
        <h3>Dasar Evaluasi Hardware</h3>

        <ul>
          <li>RAM di bawah 8 GB masuk kategori kritis; 8–12 GB perhatian; di atas 12 GB aman.</li>
          <li>NVMe masuk kategori aman, SSD kategori perhatian, dan HDD saja kategori kritis.</li>
          <li>Jika terdapat beberapa media penyimpanan, penilaian mengikuti prioritas NVMe, kemudian SSD, kemudian HDD.</li>
          <li>Core 2 atau kurang kritis, 3–5 perhatian, dan 6 atau lebih aman.</li>
          <li>Thread 4 atau kurang kritis, 5–11 perhatian, dan 12 atau lebih aman.</li>
          <li>Usia 0–6 tahun aman, 7–9 tahun perhatian, dan 10 tahun ke atas perlu penggantian.</li>
          <li>Tahun pengadaan ditampilkan dan dipakai untuk menghitung usia perangkat.</li>
          <li>Processor, GPU, dan sistem operasi tidak menjadi penentu kategori dalam kriteria ini.</li>
          <li>Riwayat Perbaikan dan Perawatan tidak memengaruhi evaluasi hardware.</li>
          <li>Data spesifikasi yang kosong atau tidak dikenali tidak dianggap aman.</li>
        </ul>
      </section>
    `;
  }

  // =======================================================
  // HALAMAN RIWAYAT PERBAIKAN
  // =======================================================

  function renderRepairPageForType(type) {
    if (!isAdmin()) {
      return `
        <section class="glass-card">
          <h3>Akses Admin diperlukan</h3>
          <p>Riwayat perbaikan hanya tersedia untuk Admin.</p>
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

  // =======================================================
  // PENGGABUNGAN JENIS PERANGKAT
  // =======================================================

  function renderHardwarePage() {
    if (state.type === "printers") {
      return renderPrinterHardwarePage();
    }

    if (state.type === "all") {
      return `
        ${renderComputerHardwarePage()}
        ${renderPrinterHardwarePage()}
      `;
    }

    return renderComputerHardwarePage();
  }

  function renderRepairPage() {
    if (!isAdmin()) {
      return `
        <section class="glass-card">
          <h3>Akses Admin diperlukan</h3>
          <p>Riwayat perbaikan hanya tersedia untuk Admin.</p>
        </section>
      `;
    }

    if (state.type === "all") {
      return `
        ${renderRepairPageForType("computers")}
        ${renderRepairPageForType("printers")}
      `;
    }

    return renderRepairPageForType(state.type);
  }

  // =======================================================
  // PANEL FILTER
  // =======================================================

  function renderFilterPanel() {
    if (!state.filterOpen) return "";

    const selected = (value, current) =>
      value === current ? "inventory-primary" : "";

    const profileDescription = {
      basic: "Menggunakan kriteria evaluasi yang berlaku.",
      strict: "Profil standar lebih ketat.",
      light: "Profil standar lebih ringan."
    };

    return `
      <div
        class="evaluation-filter-backdrop"
        data-filter-close="true"
        style="
          position:fixed;
          inset:0;
          z-index:9998;
          display:flex;
          align-items:flex-end;
          justify-content:center;
          padding:12px;
          background:rgba(0,0,0,.58);
        "
      >
        <section
          class="glass-card evaluation-filter-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="evaluationFilterTitle"
          data-filter-panel="true"
          style="
            width:min(100%,620px);
            max-height:88vh;
            overflow:auto;
            padding:18px;
            border:1px solid var(--border);
            border-radius:18px;
            background:var(--card-bg,var(--background));
            box-shadow:0 18px 55px rgba(0,0,0,.32);
          "
        >
          <div style="
            display:flex;
            align-items:flex-start;
            justify-content:space-between;
            gap:12px;
          ">
            <div>
              <h3 id="evaluationFilterTitle" style="margin:0;">
                Filter Evaluasi
              </h3>

              <p style="
                margin:5px 0 0;
                color:var(--text-muted);
                font-size:12px;
              ">
                Tentukan tampilan data sebelum hasil ditampilkan.
              </p>
            </div>

            <button
              type="button"
              class="inventory-button"
              data-filter-close-button
              aria-label="Tutup filter"
            >
              ✕
            </button>
          </div>

          <div style="margin-top:18px;">
            <strong style="display:block;margin-bottom:9px;font-size:13px;">
              Dasar Evaluasi
            </strong>

            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <button
                type="button"
                class="inventory-button ${selected("hardware", state.draft.view)}"
                data-draft-view="hardware"
              >
                ${icon("monitor")} Hardware
              </button>

              ${isAdmin() ? `
                <button
                  type="button"
                  class="inventory-button ${selected("repair", state.draft.view)}"
                  data-draft-view="repair"
                >
                  ${icon("history")} Riwayat Perbaikan
                </button>
              ` : `
                <button
                  type="button"
                  class="inventory-button"
                  disabled
                  style="opacity:.5;cursor:not-allowed;"
                >
                  ${icon("history")} Riwayat Perbaikan (Admin)
                </button>
              `}
            </div>
          </div>

          <div style="margin-top:18px;">
            <strong style="display:block;margin-bottom:9px;font-size:13px;">
              Jenis Perangkat
            </strong>

            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <button
                type="button"
                class="inventory-button ${selected("all", state.draft.type)}"
                data-draft-type="all"
              >
                Semua
              </button>

              <button
                type="button"
                class="inventory-button ${selected("computers", state.draft.type)}"
                data-draft-type="computers"
              >
                ${icon("komputer")} Komputer
              </button>

              <button
                type="button"
                class="inventory-button ${selected("printers", state.draft.type)}"
                data-draft-type="printers"
              >
                ${icon("printer")} Printer
              </button>
            </div>
          </div>

          <div style="margin-top:18px;">
            <strong style="display:block;margin-bottom:9px;font-size:13px;">
              Profil Standar
            </strong>

            <div style="
              display:grid;
              grid-template-columns:repeat(3,minmax(0,1fr));
              gap:8px;
            ">
              <button
                type="button"
                class="inventory-button ${selected("basic", state.draft.profile)}"
                data-draft-profile="basic"
                style="min-width:0;white-space:normal;"
              >
                Standar Dasar
              </button>

              <button
                type="button"
                class="inventory-button ${selected("strict", state.draft.profile)}"
                data-draft-profile="strict"
                style="min-width:0;white-space:normal;"
              >
                Standar Ketat
              </button>

              <button
                type="button"
                class="inventory-button ${selected("light", state.draft.profile)}"
                data-draft-profile="light"
                style="min-width:0;white-space:normal;"
              >
                Standar Ringan
              </button>
            </div>

            <p style="
              margin:8px 0 0;
              color:var(--text-muted);
              font-size:11px;
              line-height:1.5;
            ">
              ${esc(profileDescription[state.draft.profile] || profileDescription.basic)}
              Hasil evaluasi tetap mengikuti kriteria yang berlaku.
            </p>
          </div>

          <div style="
            display:flex;
            flex-wrap:wrap;
            gap:8px;
            margin-top:20px;
          ">
            <button
              type="button"
              class="inventory-button"
              data-filter-reset
            >
              Reset
            </button>

            <button
              type="button"
              class="inventory-button inventory-primary"
              data-filter-apply
              style="flex:1 1 160px;"
            >
              Terapkan Filter
            </button>
          </div>
        </section>
      </div>
    `;
  }

  // =======================================================
  // RINGKASAN FILTER
  // =======================================================

  function renderFilterSummary() {
    const viewLabel = state.view === "repair"
      ? "Riwayat Perbaikan"
      : "Hardware";

    const typeLabel = {
      all: "Semua Perangkat",
      computers: "Komputer",
      printers: "Printer"
    }[state.type] || "Semua Perangkat";

    const profileLabel = {
      basic: "Standar Dasar",
      strict: "Standar Ketat",
      light: "Standar Ringan"
    }[state.profile] || "Standar Dasar";

    return `
      <section class="glass-card" style="
        display:flex;
        align-items:center;
        justify-content:space-between;
        gap:12px;
        flex-wrap:wrap;
      ">
        <div style="min-width:0;">
          <strong style="display:block;font-size:13px;">
            Filter aktif
          </strong>

          <span style="
            display:block;
            margin-top:4px;
            color:var(--text-muted);
            font-size:11px;
            line-height:1.5;
          ">
            ${esc(viewLabel)} · ${esc(typeLabel)} · ${esc(profileLabel)}
          </span>
        </div>

        <button
          type="button"
          class="inventory-button"
          id="evaluationFilterOpen"
        >
          ${icon("filter")} Filter
        </button>
      </section>
    `;
  }

  // =======================================================
  // TAMPILAN UTAMA
  // =======================================================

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
              Evaluasi kondisi hardware dan riwayat perbaikan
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

        ${renderFilterSummary()}
        ${renderFilterPanel()}

        ${state.view === "hardware"
          ? renderHardwarePage()
          : renderRepairPage()
        }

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

    $("#evaluationFilterOpen")?.addEventListener("click", () => {
      state.draft = {
        view: state.view,
        type: state.type,
        profile: state.profile
      };

      state.filterOpen = true;
      render();
    });

    root.querySelectorAll(
      "[data-filter-close], [data-filter-close-button]"
    ).forEach(element => {
      element.addEventListener("click", event => {
        if (event.target.closest("[data-filter-panel]")) return;

        state.filterOpen = false;
        render();
      });
    });

    root.querySelectorAll("[data-draft-view]").forEach(button => {
      button.addEventListener("click", () => {
        if (
          button.dataset.draftView === "repair" &&
          !isAdmin()
        ) {
          return;
        }

        state.draft.view = button.dataset.draftView;
        render();
      });
    });

    root.querySelectorAll("[data-draft-type]").forEach(button => {
      button.addEventListener("click", () => {
        state.draft.type = button.dataset.draftType;
        render();
      });
    });

    root.querySelectorAll("[data-draft-profile]").forEach(button => {
      button.addEventListener("click", () => {
        state.draft.profile = button.dataset.draftProfile;
        render();
      });
    });

    $("[data-filter-reset]")?.addEventListener("click", () => {
      state.draft = {
        view: "hardware",
        type: "all",
        profile: "basic"
      };

      render();
    });

    $("[data-filter-apply]")?.addEventListener("click", () => {
      state.view = isAdmin()
        ? state.draft.view
        : "hardware";

      state.type = state.draft.type;
      state.profile = state.draft.profile;
      state.filterOpen = false;

      render();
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
