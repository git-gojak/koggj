
/* =========================================================
   GOJAK TECHOPS — PANDUAN
   File: js/guide.js

   - Menggunakan sistem ikon SVG bawaan TechOpsIcons
   - Menggunakan CSS yang sudah tersedia
   - Panduan Pengguna dan Panduan Admin
   - Tidak menambahkan CSS atau library baru
   ========================================================= */

(function () {
  "use strict";

  const root = document.getElementById("guideRoot");

  if (!root) {
    console.warn("Panduan: guideRoot tidak ditemukan.");
    return;
  }

  // =====================================================
  // IKON SVG BAWAAN APLIKASI
  // =====================================================

  function icon(name) {
    if (!window.TechOpsIcons) return "";
    return window.TechOpsIcons.render(name);
  }

  // =====================================================
  // KOMPONEN BAGIAN PANDUAN
  // =====================================================

  function guideItem(number, title, iconName, content) {
    return `
      <details class="maintenance-form-section">

        <summary class="maintenance-form-section-title">
          <span>${icon(iconName)}</span>
          <h3>${number}. ${title}</h3>
        </summary>

        <div class="maintenance-form">
          ${content}
        </div>

      </details>
    `;
  }

  // =====================================================
  // KELOMPOK PANDUAN
  // =====================================================

  function guideGroup(title, description, content) {
    return `
      <div class="inventory-page">

        <div class="section-heading">
          <div>
            <h3>${title}</h3>
            <p>${description}</p>
          </div>
        </div>

        <div class="inventory-page">
          ${content}
        </div>

      </div>
    `;
  }

  // =====================================================
  // TAMPILAN UTAMA
  // =====================================================

  root.innerHTML = `

    <div class="inventory-page">

      <div class="dashboard-lower-grid">

        <!-- =========================================
             KOLOM KIRI — PENGGUNA UMUM
             ========================================= -->

        ${guideGroup(
          "Panduan Pengguna",
          "Petunjuk penggunaan fitur yang tersedia untuk pengguna umum.",
          `

          ${guideItem(1, "Dashboard", "dashboard", `

            <p>
              Dashboard merupakan halaman utama yang menampilkan
              ringkasan kondisi inventaris dan aktivitas operasional.
            </p>

            <ol>
              <li><strong>Total Komputer:</strong> jumlah inventaris komputer.</li>
              <li><strong>Total Printer:</strong> jumlah inventaris printer.</li>
              <li><strong>Riwayat Maintenance:</strong> jumlah aktivitas yang tercatat.</li>
              <li><strong>Kondisi Baik:</strong> ringkasan perangkat dengan kondisi baik.</li>
            </ol>

            <p>
              Dashboard juga menampilkan monitoring perangkat
              berdasarkan unit dan aktivitas Maintenance terbaru.
            </p>

          `)}

          ${guideItem(2, "Komputer", "komputer", `

            <p>
              Halaman Komputer digunakan untuk melihat inventaris
              dan spesifikasi perangkat komputer.
            </p>

            <p><strong>Informasi yang tersedia:</strong></p>

            <ul>
              <li>Tahun perolehan.</li>
              <li>Computer Name, merek, dan model.</li>
              <li>Asset / Serial ID.</li>
              <li>Pengguna perangkat.</li>
              <li>CPU, Core, Thread, RAM, Storage, GPU, dan OS.</li>
              <li>Status dan riwayat perubahan perangkat.</li>
            </ul>

            <p><strong>Cara menggunakan:</strong></p>

            <ol>
              <li>Buka menu Komputer.</li>
              <li>Gunakan kolom pencarian untuk menemukan perangkat.</li>
              <li>Klik judul kolom untuk mengurutkan data.</li>
              <li>Pilih Detail untuk melihat informasi perangkat.</li>
              <li>Gunakan navigasi halaman untuk melihat data lainnya.</li>
            </ol>

          `)}

          ${guideItem(3, "Printer", "printer", `

            <p>
              Halaman Printer digunakan untuk melihat inventaris
              dan informasi operasional perangkat printer.
            </p>

            <p><strong>Informasi yang tersedia:</strong></p>

            <ul>
              <li>Serial Number dan unit.</li>
              <li>Merek dan model printer.</li>
              <li>Jenis tinta.</li>
              <li>Tanggal FTP.</li>
              <li>Masa Pakai (MP).</li>
              <li>Status perangkat.</li>
            </ul>

            <p><strong>Cara menggunakan:</strong></p>

            <ol>
              <li>Buka menu Printer.</li>
              <li>Cari perangkat melalui kolom pencarian.</li>
              <li>Gunakan judul kolom untuk mengurutkan data.</li>
              <li>Pilih Detail untuk melihat informasi printer.</li>
            </ol>

          `)}

          ${guideItem(4, "Maintenance", "wrench", `

            <p>
              Halaman Maintenance menampilkan riwayat kegiatan
              perawatan dan perbaikan komputer maupun printer.
            </p>

            <p><strong>Jenis kegiatan:</strong></p>

            <ul>
              <li><strong>Perawatan:</strong> kegiatan pemeliharaan perangkat.</li>
              <li><strong>Perbaikan:</strong> kegiatan penanganan kerusakan perangkat.</li>
            </ul>

            <p>
              Gunakan kolom pencarian untuk menemukan catatan
              berdasarkan perangkat, serial, kegiatan, atau teknisi.
              Data juga dapat diurutkan melalui judul kolom.
            </p>

          `)}

          ${guideItem(5, "QR Info", "scan", `

            <p>
              QR Info digunakan untuk melihat informasi perangkat
              melalui kode QR yang terpasang pada komputer atau printer.
            </p>

            <p><strong>Cara menggunakan:</strong></p>

            <ol>
              <li>Tekan tombol QR Scanner pada navigasi HP.</li>
              <li>Izinkan akses kamera jika browser memintanya.</li>
              <li>Arahkan kamera ke kode QR perangkat.</li>
              <li>Tunggu sampai informasi perangkat ditemukan.</li>
              <li>Periksa informasi perangkat yang ditampilkan.</li>
            </ol>

            <p>
              Pengguna umum hanya dapat melihat informasi perangkat.
              Fitur pencatatan Maintenance melalui hasil pemindaian
              memerlukan login Admin.
            </p>

          `)}

          ${guideItem(6, "Evaluasi Perangkat", "chart", `

            <p>
              Halaman Evaluasi digunakan untuk melihat analisis
              kondisi dan kelayakan perangkat komputer maupun printer.
            </p>

            <ul>
              <li>Evaluasi komputer berdasarkan informasi inventaris dan spesifikasi.</li>
              <li>Evaluasi printer berdasarkan usia FTP dan riwayat perbaikan.</li>
              <li>Ringkasan perangkat yang perlu diperhatikan atau dipertimbangkan penggantiannya.</li>
            </ul>

            <p>
              Riwayat Maintenance pada bagian evaluasi hanya
              ditampilkan untuk Admin.
            </p>

          `)}

          `
        )}

        <!-- =========================================
             KOLOM KANAN — ADMIN / TEKNISI
             ========================================= -->

        ${guideGroup(
          "Panduan Admin dan Teknisi",
          "Petunjuk pengelolaan data dan fitur yang memerlukan login Admin.",
          `

          ${guideItem(7, "Login dan Logout", "shield", `

            <p><strong>Login Admin:</strong></p>

            <ol>
              <li>Tekan ikon profil GT di bagian kanan atas.</li>
              <li>Masukkan PIN Admin sebanyak 6 digit.</li>
              <li>Tekan tombol Masuk.</li>
              <li>Setelah berhasil, fitur khusus Admin akan tersedia.</li>
            </ol>

            <p><strong>Logout:</strong></p>

            <ol>
              <li>Tekan ikon profil GT.</li>
              <li>Pilih Keluar.</li>
              <li>Pastikan sesi Admin sudah berakhir.</li>
            </ol>

            <p>
              Jaga kerahasiaan PIN dan jangan membagikannya
              kepada pihak yang tidak memiliki kewenangan.
            </p>

          `)}

          ${guideItem(8, "Menambah dan Mengubah Data", "package", `

            <p>
              Penambahan dan perubahan data komputer maupun printer
              hanya dapat dilakukan setelah login Admin.
            </p>

            <p><strong>Menambah perangkat:</strong></p>

            <ol>
              <li>Buka menu Komputer atau Printer.</li>
              <li>Pilih Tambah.</li>
              <li>Isi informasi perangkat sesuai data sebenarnya.</li>
              <li>Periksa kembali seluruh informasi.</li>
              <li>Simpan data.</li>
            </ol>

            <p><strong>Mengubah perangkat:</strong></p>

            <ol>
              <li>Cari perangkat yang akan diperbarui.</li>
              <li>Pilih Edit.</li>
              <li>Perbarui informasi yang diperlukan.</li>
              <li>Periksa kembali perubahan.</li>
              <li>Simpan perubahan.</li>
            </ol>

          `)}

          ${guideItem(9, "Mengarsipkan Perangkat", "archive", `

            <p>
              Fitur Arsip digunakan untuk menandai perangkat
              yang tidak lagi termasuk inventaris aktif.
              Data perangkat tidak dihapus sehingga riwayatnya
              tetap dapat dipertahankan.
            </p>

            <p><strong>Mengarsipkan:</strong></p>

            <ol>
              <li>Buka menu Komputer atau Printer.</li>
              <li>Cari perangkat yang akan diarsipkan.</li>
              <li>Pilih Arsip.</li>
              <li>Ikuti konfirmasi yang ditampilkan.</li>
            </ol>

            <p><strong>Mengaktifkan kembali:</strong></p>

            <ol>
              <li>Temukan perangkat berstatus Arsip.</li>
              <li>Pilih Aktifkan atau Pulihkan.</li>
              <li>Periksa kembali status perangkat.</li>
            </ol>

          `)}

          ${guideItem(10, "Mencatat Maintenance melalui QR", "scan", `

            <p>
              Admin dapat mencatat kegiatan Maintenance
              melalui pemindaian QR perangkat.
            </p>

            <ol>
              <li>Buka QR Scanner.</li>
              <li>Pindai kode QR perangkat yang ditangani.</li>
              <li>Periksa informasi perangkat yang ditemukan.</li>
              <li>Pilih opsi pencatatan Maintenance jika tersedia.</li>
              <li>Isi tanggal dan jenis kegiatan.</li>
              <li>Lengkapi keterangan, kondisi, refill, dan penanganan sesuai kebutuhan.</li>
              <li>Periksa kembali data sebelum menyimpan.</li>
            </ol>

            <p>
              Jenis kegiatan yang digunakan adalah Perawatan
              atau Perbaikan. Jadwal Perawatan berikutnya
              mengikuti aturan jenis perangkat.
            </p>

          `)}

          ${guideItem(11, "Pengajuan Tinta", "droplet", `

            <p>
              Pengajuan Tinta digunakan untuk menghitung kebutuhan
              tinta printer dan menyusun rencana pembelian.
            </p>

            <ol>
              <li>Login sebagai Admin.</li>
              <li>Buka menu Pengajuan Tinta.</li>
              <li>Periksa daftar printer dan tipe tinta.</li>
              <li>Periksa rincian kebutuhan berdasarkan unit.</li>
              <li>Periksa rekapitulasi kebutuhan berdasarkan tipe tinta.</li>
              <li>Periksa pembagian kebutuhan ke dalam empat tahap pembelian.</li>
              <li>Unduh hasil pengajuan jika diperlukan.</li>
            </ol>

            <p>
              Printer berstatus Arsip tidak dihitung dalam
              perencanaan kebutuhan tinta.
            </p>

          `)}

          ${guideItem(12, "QR Generator", "qr-generator", `

            <p>
              QR Generator digunakan oleh Admin untuk membuat
              kode QR perangkat dan menyiapkan PDF stiker.
            </p>

            <ol>
              <li>Login sebagai Admin.</li>
              <li>Buka menu QR Generator.</li>
              <li>Pilih perangkat yang akan dibuatkan QR.</li>
              <li>Periksa data perangkat yang dipilih.</li>
              <li>Jalankan proses pembuatan QR.</li>
              <li>Unduh PDF stiker QR yang dihasilkan.</li>
            </ol>

            <p>
              Pastikan kode QR yang dicetak sesuai dengan
              perangkat yang akan diberi label.
            </p>

          `)}

          ${guideItem(13, "Hardware Scanner", "cpu", `

            <p>
              Hardware Scanner digunakan Admin untuk membaca
              spesifikasi komputer melalui komputer yang dipindai.
            </p>

            <ol>
              <li>Pastikan sudah login sebagai Admin.</li>
              <li>Buka menu Komputer.</li>
              <li>Pilih perangkat yang akan dipindai.</li>
              <li>Jalankan Hardware Scanner pada komputer tersebut.</li>
              <li>Tunggu sampai data spesifikasi terbaca.</li>
              <li>Periksa ringkasan perubahan yang ditemukan.</li>
              <li>Simpan hasil pemindaian setelah data diperiksa.</li>
            </ol>

            <p>
              Pastikan komputer yang dipindai dapat dijangkau
              melalui jaringan dan layanan Hardware Scanner
              sedang berjalan.
            </p>

          `)}

          ${guideItem(14, "Mengganti PIN Admin", "key-round", `

            <p>
              PIN Admin dapat diganti melalui menu profil
              setelah berhasil login.
            </p>

            <ol>
              <li>Pastikan sudah login sebagai Admin.</li>
              <li>Tekan ikon profil GT.</li>
              <li>Pilih Ganti PIN.</li>
              <li>Masukkan PIN lama.</li>
              <li>Masukkan PIN baru sebanyak 6 digit.</li>
              <li>Masukkan kembali PIN baru untuk konfirmasi.</li>
              <li>Simpan PIN baru.</li>
            </ol>

            <p>
              Gunakan PIN yang mudah diingat oleh Admin
              tetapi tidak mudah ditebak oleh orang lain.
            </p>

          `)}

          `
        )}

      </div>

    </div>
  `;

  // =====================================================
  // REFERENSI MODUL
  // =====================================================

  window.TechOpsGuide = {
    render: () => root
  };

})();
