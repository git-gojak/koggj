RANCANGAN INTEGRASI QR GENERATOR KE INVENTORY TECHOPS

1. Tujuan

Mengintegrasikan fitur pembuatan QR Stiker ke dalam halaman Inventory Komputer dan Inventory Printer.

QR Generator tidak lagi ditampilkan sebagai halaman tersendiri. Proses pembuatan QR dilakukan langsung dari tabel inventaris masing-masing perangkat melalui checkbox.

Tujuan utamanya:

- Mempermudah pemilihan perangkat yang akan dibuatkan QR.
- Tidak perlu memuat data inventaris dua kali.
- Menggunakan satu file JavaScript khusus untuk memproses QR komputer dan printer.
- Mempertahankan QR Generator lama sebagai acuan pembuatan QR dan PDF.

2. Ketentuan Utama

File "js/qr-generator.js" TIDAK BOLEH DIUBAH.

File tersebut hanya digunakan sebagai referensi untuk mempelajari dan mengikuti:

- Format data QR.
- Penggunaan serial number sebagai isi QR.
- Label nama perangkat.
- Desain dan komposisi QR.
- Ukuran stiker.
- Tata letak PDF A4.
- Pengaturan kolom dan baris.
- Library QR Code Styling dan jsPDF.

Tidak memindahkan, menghapus, atau mengubah fungsi yang sudah ada di dalam file tersebut.

3. Struktur File

File baru yang akan dibuat:

js/
├── inventory.js
├── qr-generator.js       (tetap utuh, hanya sebagai referensi)
├── inventory-qr.js       (file baru)
└── ...

Pembagian Tanggung Jawab

File| Fungsi
"inventory.js"| Menampilkan tabel inventaris, checkbox pemilihan perangkat, dan tombol pembuatan QR.
"inventory-qr.js"| Memproses pilihan perangkat, membuat QR, menyusun stiker, dan menghasilkan PDF.
"qr-generator.js"| Menjadi acuan format dan standar pembuatan QR serta PDF. Tidak boleh diubah.

4. Integrasi Inventory Komputer

Pada halaman Inventory Komputer:

1. Tambahkan checkbox pada setiap baris tabel.
2. Tambahkan pilihan Pilih Semua.
3. Pilihan mengikuti data komputer yang sedang ditampilkan.
4. Tambahkan tombol Buat QR.
5. Tampilkan jumlah perangkat yang dipilih.
6. Perangkat yang dicentang dikirim ke "inventory-qr.js".
7. Hasil berupa PDF stiker QR komputer.

5. Integrasi Inventory Printer

Pada halaman Inventory Printer:

1. Tambahkan checkbox pada setiap baris tabel.
2. Tambahkan pilihan Pilih Semua.
3. Pilihan mengikuti data printer yang sedang ditampilkan.
4. Tambahkan tombol Buat QR.
5. Tampilkan jumlah perangkat yang dipilih.
6. Perangkat yang dicentang dikirim ke "inventory-qr.js".
7. Hasil berupa PDF stiker QR printer.

6. Mekanisme Pemrosesan

Satu file "inventory-qr.js" menangani dua jenis proses:

A. QR Komputer

- Sumber data: Inventory Komputer.
- Isi QR: Serial komputer.
- Label: Serial dan nama komputer.
- Nama PDF: "Cetak_Stiker_Komputer.pdf".

B. QR Printer

- Sumber data: Inventory Printer.
- Isi QR: Serial printer.
- Label: Serial dan unit printer.
- Nama PDF: "Cetak_Stiker_Printer.pdf".

Kedua proses menggunakan mesin yang sama, tetapi data dan hasil PDF tetap dibedakan berdasarkan jenis perangkat.

7. Alur Kerja

INVENTORY TECHOPS
       |
       |-----------------------|
       |                       |
INVENTORY KOMPUTER       INVENTORY PRINTER
       |                       |
   Checkbox                 Checkbox
       |                       |
   Pilih Komputer           Pilih Printer
       |                       |
   Tombol Buat QR           Tombol Buat QR
       |                       |
       |-----------------------|
                   |
             inventory-qr.js
                   |
             Validasi Data
                   |
              Proses QR
                   |
              Susun Stiker
                   |
              Buat PDF A4
                   |
          |-------------------|
          |                   |
      PDF Komputer        PDF Printer

8. Ketentuan Teknis dan Keamanan

- Tidak mengambil ulang data inventaris melalui API jika data sudah tersedia di "inventory.js".
- Menggunakan data perangkat yang sudah dimuat oleh Inventory.
- Tidak mengubah mekanisme komunikasi dengan backend Apps Script.
- Tidak mengubah database Google Sheets.
- Tidak mengganggu QR Scanner dan QR Info yang sudah berjalan.
- Fitur pembuatan QR hanya dapat digunakan Admin.
- Serial kosong tidak boleh dibuatkan QR.
- Serial duplikat harus ditangani agar tidak menghasilkan stiker yang ambigu.
- Pilihan checkbox harus tetap konsisten ketika pencarian, pengurutan, dan pagination digunakan.
- Perubahan halaman atau pemuatan ulang data harus ditangani agar pilihan lama tidak menyebabkan QR perangkat yang salah.
- Proses QR komputer dan printer harus dapat dijalankan secara terpisah.

9. File yang Direncanakan Berubah

File| Tindakan
"index.html"| Menghilangkan halaman dan navigasi QR Generator tersendiri serta memuat file baru sesuai kebutuhan.
"js/inventory.js"| Menambahkan checkbox dan tombol QR pada Inventory Komputer dan Printer.
"js/inventory-qr.js"| Membuat file baru sebagai mesin pemrosesan QR komputer dan printer.
"js/qr-generator.js"| TIDAK DIUBAH.

File backend, API, CSS, dan database tidak perlu diubah kecuali hasil pemeriksaan kode membuktikan ada kebutuhan yang benar-benar tidak dapat dihindari.

10. Tahapan Pengerjaan

1. Periksa kembali kode terbaru "inventory.js", "index.html", dan "qr-generator.js".
2. Pelajari mekanisme tabel komputer dan printer serta struktur data keduanya.
3. Pelajari detail proses pembuatan QR dan PDF lama sebagai acuan.
4. Buat "inventory-qr.js" secara mandiri.
5. Integrasikan checkbox dan tombol QR pada Inventory Komputer dan Printer.
6. Integrasikan pemanggilan file baru.
7. Uji pembuatan QR komputer.
8. Uji pembuatan QR printer.
9. Uji pencarian, pengurutan, pagination, dan pilihan perangkat.
10. Pastikan fitur inventaris, QR Scanner, QR Info, dan fungsi lama tidak mengalami regresi.

11. Prinsip Pengerjaan

Jangan mengubah sesuatu yang tidak diperlukan.

- QR Generator lama harus tetap utuh.
- Mesin QR baru berdiri sendiri.
- Inventory menjadi tempat memilih perangkat.
- Satu mesin baru melayani komputer dan printer.
- Tidak membuat halaman QR Generator baru.
- Tidak mengubah backend dan database tanpa alasan teknis yang terbukti.

Pengerjaan baru dimulai setelah pemeriksaan kode terbaru selesai dan rancangan ini dijadikan acuan utama.
