
(function () {
  "use strict";

  // Standar evaluasi bersama untuk seluruh pengguna.
  // Perubahan standar dilakukan melalui file ini.

  window.TechOpsEvalStandard = {
    version: 1,
    pageSize: 5,

    computer: {
      weights: {
        age: 1,
        cpu: 1,
        core: 1,
        thread: 1,
        ram: 1,
        storage: 1
      },

      age: {
        suitableMax: 8,
        attentionMax: 12
      },

      cpu: {
        entryClass: 3,
        suitableMinClass: 5
      },

      core: {
        replaceMax: 1,
        attentionMax: 3
      },

      thread: {
        replaceMax: 4,
        attentionMax: 11
      },

      ram: {
        replaceBelowGb: 4,
        ddr4AttentionMaxGb: 8,
        ddr5AttentionMaxGb: 7,
        unknownTypeStatus: "attention"
      },

      storage: {
        nvme: "suitable",
        ssd: "attention",
        hdd: "replacement",
        unknown: "attention"
      },

      specialRule: {
        enabled: true,
        minAge: 9,
        cpuClass: 3,
        maxCore: 2,
        ramType: "DDR3",
        outcome: "replacement",
        reason:
          "Platform perangkat tidak layak di-upgrade berdasarkan kombinasi usia, kelas prosesor, core, dan jenis RAM."
      }
    },

    printer: {
      weights: {
        age: 1,
        repairs: 1
      },

      age: {
        suitableMax: 5,
        attentionMax: 8
      },

      repairs: {
        suitableMax: 1,
        attentionMax: 3
      }
    }
  };
})();
