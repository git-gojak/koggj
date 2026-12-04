# GoJak TechOps — Architecture Guide

Dokumentasi struktur dan hubungan antarfile aplikasi GoJak TechOps.

## 1. Struktur Repository

```text
techops-ui/
│
├── index.html
├── api.js
├── sw.js
├── manifest.webmanifest
│
├── css/
│   ├── reset.css
│   ├── tokens.css
│   ├── typography.css
│   ├── layout.css
│   ├── components.css
│   ├── dashboard.css
│   ├── modals.css
│   └── responsive.css
│
├── js/
│   ├── app.js
│   ├── auth.js
│   ├── icons.js
│   ├── dashboard.js
│   ├── inventory.js
│   ├── eval-standard.js
│   ├── eval.js
│   ├── inventory-qr.js
│   ├── maintenance.js
│   ├── hardware.js
│   ├── guide.js
│   └── ink.js
│
├── icons/
│   ├── app-icon.svg
│   └── ui.svg
│
├── log.ps1
└── log.sh
```

## 2. Hubungan Antarfile

```mermaid
flowchart TD
    A["index.html"] --> B["api.js"]
    A --> C["js/app.js"]
    A --> D["js/auth.js"]
    A --> E["js/icons.js"]
    A --> F["Modul aplikasi"]

    F --> G["dashboard.js"]
    F --> H["inventory.js"]
    F --> I["eval.js"]
    F --> K["maintenance.js"]
    F --> L["hardware.js"]
    F --> M["guide.js"]
    F --> N["ink.js"]

    H --> J["inventory-qr.js"]

    D --> B
    G --> B
    H --> B
    I --> B
    K --> B
    L --> B
    N --> B

    I --> O["eval-standard.js"]

    B --> P["Google Apps Script"]
    P --> Q[("Google Sheets")]

    F --> E
```

**Keterangan hubungan modul:**

- `inventory.js` mengelola inventaris komputer dan printer.
- `inventory-qr.js` menyediakan mesin pembuat dan ekspor QR untuk data inventaris komputer dan printer.
- `inventory.js` menjalankan fungsi dari `inventory-qr.js`.
- `html5-qrcode` digunakan untuk kebutuhan pemindaian QR, bukan untuk membuat QR.

## 3. Urutan Pemuatan JavaScript

Berdasarkan urutan pemuatan di `index.html`:

1. `api.js`
2. `js/app.js`
3. `js/auth.js`
4. `js/icons.js`
5. `js/dashboard.js`
6. `js/inventory.js`
7. `js/eval-standard.js`
8. `js/eval.js`
9. `js/inventory-qr.js`
10. `html5-qrcode`
11. `js/maintenance.js`
12. `js/hardware.js`
13. `js/guide.js`
14. `js/ink.js`

Urutan pemuatan harus diperhatikan karena beberapa modul menggunakan fungsi dari file sebelumnya.

Khusus sistem QR, `inventory-qr.js` dimuat setelah `inventory.js` sesuai susunan integrasi saat ini. Pastikan pemanggilan fungsi generator dilakukan setelah kedua file tersedia.

## 4. Alur Komunikasi Data

```mermaid
flowchart TD
    A["Pengguna"] --> B["Tampilan aplikasi"]
    B --> C["Modul JavaScript"]
    C --> D["api.js"]
    D --> E["AuthBridge"]
    E --> F["Google Apps Script"]
    F --> G[("Google Sheets")]
    G --> F
    F --> E
    E --> D
    D --> C
    C --> B
```

## 5. Hubungan Modul Evaluasi

```mermaid
flowchart TD
    A["eval.js"] --> B["eval-standard.js"]
    A --> C["api.js"]
    C --> D["Apps Script"]
    B --> E["Aturan evaluasi"]
    A --> F["Hasil evaluasi"]
```

## 6. Hubungan Scanner Perangkat

```mermaid
flowchart TD
    A["hardware.js"] --> B["Scanner lokal"]
    B --> C["log.ps1 / log.sh"]
    C --> D["Spesifikasi perangkat"]
    D --> A
    A --> E["inventory.js"]
    E --> F["api.js"]
    F --> G["Apps Script"]
```

## 7. Hubungan Pengajuan Tinta

```mermaid
flowchart TD
    A["ink.js"] --> B["api.js"]
    B --> C["Apps Script"]
    C --> D["Data printer"]
    D --> A
    A --> E["Perhitungan kebutuhan tinta"]
    E --> F["Ekspor Excel / PDF"]
```

## 8. Fungsi File

| File | Fungsi |
|---|---|
| index.html | Kerangka halaman aplikasi |
| api.js | Komunikasi backend dan AuthBridge |
| sw.js | Cache dan Service Worker |
| manifest.webmanifest | Konfigurasi PWA |
| app.js | Navigasi aplikasi |
| auth.js | Autentikasi Admin |
| icons.js | Sistem ikon |
| dashboard.js | Dashboard |
| inventory.js | Pengelolaan inventaris komputer dan printer serta integrasi QR |
| eval-standard.js | Standar evaluasi perangkat |
| eval.js | Mesin evaluasi perangkat |
| inventory-qr.js | Mesin pembuat dan ekspor QR untuk inventaris komputer dan printer |
| maintenance.js | Pemeliharaan perangkat |
| hardware.js | Scanner spesifikasi perangkat |
| guide.js | Panduan aplikasi |
| ink.js | Pengajuan tinta |
| log.ps1 | Scanner Windows |
| log.sh | Scanner Linux |

## 9. Aturan Perubahan Kode

1. Periksa hubungan file sebelum mengubah fungsi.
2. Jangan mengubah `api.js` jika perubahan hanya menyangkut satu tampilan modul.
3. Perubahan standar evaluasi dilakukan di `eval-standard.js` jika hanya aturan yang berubah.
4. Perubahan sistem ikon diperiksa di `icons.js`.
5. Perubahan tampilan menggunakan CSS yang sudah tersedia.
6. Perubahan `sw.js` harus memperhatikan versi cache dan pembaruan PWA.
7. Jangan menghapus fungsi bersama sebelum memastikan tidak digunakan file lain.
8. Perubahan sistem QR inventaris diperiksa pada `inventory.js` dan `inventory-qr.js`.
9. QR Generator inventaris dan QR Scanner merupakan fungsi berbeda. Jangan menghapus pustaka atau fungsi pemindaian QR ketika mengubah generator QR.

## 10. Batas Dokumentasi

Dokumen ini menggambarkan struktur frontend repository `techops-ui`.

Kode Google Apps Script dan Google Sheets berada di luar repository ini sehingga perlu dokumentasi terpisah.

Tujuan dokumentasi ini adalah menjadi peta acuan sebelum perubahan kode agar dampaknya dapat diperiksa dan modul lain tidak ikut terganggu.
