# Reystream (Web & Desktop Windows)

**Reystream** adalah aplikasi streaming film & series berbasis HTML/CSS/JS yang tersedia dalam versi **Web** dan **Desktop Windows (`.exe`)** dengan pemblokir popup bawaan.

- **Versi Web:** [https://reystream.vercel.app](https://reystream.vercel.app)
- **Aplikasi Desktop Windows (`.exe`):** dibangun dengan [Electron](https://www.electronjs.org/) lengkap dengan pemblokir popup bawaan.

## Pilih File Download yang Tepat

Buka halaman [Releases v1.0.5](https://github.com/ReyAdam/Reystream/releases/tag/v1.0.5) dan pilih sesuai PC Anda:

| File | Untuk PC | Keterangan |
| --- | --- | --- |
| [`Reystream-Setup-1.0.5-x64.exe`](https://github.com/ReyAdam/Reystream/releases/download/v1.0.5/Reystream-Setup-1.0.5-x64.exe) | Windows 10/11 64-bit *(Intel/AMD)* | **Direkomendasikan** — installer dengan shortcut Desktop & Start Menu, tanpa wajib hak Admin |
| [`Reystream-Portable-1.0.5-x64.exe`](https://github.com/ReyAdam/Reystream/releases/download/v1.0.5/Reystream-Portable-1.0.5-x64.exe) | Windows 10/11 64-bit *(Intel/AMD)* | Portable — langsung jalankan tanpa install |
| [`Reystream-Setup-1.0.5-ia32.exe`](https://github.com/ReyAdam/Reystream/releases/download/v1.0.5/Reystream-Setup-1.0.5-ia32.exe) | Windows 10/11 32-bit *(PC lama)* | Installer 32-bit |
| [`Reystream-Portable-1.0.5-ia32.exe`](https://github.com/ReyAdam/Reystream/releases/download/v1.0.5/Reystream-Portable-1.0.5-ia32.exe) | Windows 10/11 32-bit *(PC lama)* | Portable 32-bit |
| [`Reystream-Setup-1.0.5-arm64.exe`](https://github.com/ReyAdam/Reystream/releases/download/v1.0.5/Reystream-Setup-1.0.5-arm64.exe) | Windows 11 ARM64 *(Snapdragon/Surface)* | Installer native ARM64 |

> **Pengguna Windows 7 / 8 / Linux / macOS:** gunakan versi web di [reystream.vercel.app](https://reystream.vercel.app) atau [reyadam.github.io/Reystream](https://reyadam.github.io/Reystream/) (Chromium/Electron modern mendukung Windows 10 & 11).

> **Catatan Windows SmartScreen:** karena file `.exe` belum di-sign sertifikat code-signing berbayar, Windows mungkin menampilkan *"Windows protected your PC"*. Klik **More info** → **Run anyway** untuk menjalankan aplikasi.

## Fitur Kompatibilitas Desktop

- **Update Otomatis Dalam Aplikasi**: saat aplikasi lama dibuka, popup UPDATE akan muncul lengkap dengan rincian perubahan (*Apa yang baru*) serta progres unduhan dan verifikasi SHA-256 sebelum memasang pembaruan secara otomatis (juga tersedia tombol **Cek Update** di menu Pengaturan).
- **Mendukung Semua Arsitektur Windows Modern**: `x64`, `ia32` (32-bit), dan `arm64`.
- **Tidak Wajib Hak Administrator**: installer menggunakan mode per-user (`asInvoker` / `perMachine: false`) sehingga aman di PC kantor/kampus/terbatas.
- **Dependensi Lokal (Bebas Blokir CDN)**: `@supabase/supabase-js` sudah dibundel di `app/vendor/supabase.min.js`.
- **Pemblokir Popup & Redirect Iklan Otomatis**: popup iklan dari iframe pihak ketiga diblokir di level Electron (`setWindowOpenHandler` & `will-navigate`), sementara tautan sosial resmi dibuka di browser default.
- **Server Lokal Internal Aman**: mencoba port tetap (`45821–45823`) lalu otomatis fallback ke port bebas jika bentrok (`EADDRINUSE`) atau terblokir reservasi Hyper-V/WSL2 (`EACCES`).
- **User-Agent Chrome Standar & Fix YouTube Error 153**: menghindari pemblokiran player video pihak ketiga.
- **Pemulihan Otomatis**: deteksi posisi jendela multi-monitor (tidak hilang di luar layar saat monitor kedua dicabut), pemulihan jika renderer crash, dan fallback software rendering otomatis jika driver GPU bermasalah (`--disable-gpu`).
- **Pintasan Keyboard**:
  - `F11` — Fullscreen / keluar fullscreen
  - `F5` / `Ctrl+R` — Muat ulang halaman
  - `Ctrl+Shift+I` — DevTools

## Struktur Proyek

```text
Reystream/
├── app/                     # Source code versi Web (+ vendor/supabase.min.js lokal)
├── electron/
│   ├── main.js              # Proses utama Electron + server lokal + recovery + blokir popup
│   ├── preload.js           # Preload bridge aman
│   └── updater.js           # Pemeriksaan, unduhan, verifikasi SHA-256 & pemasangan update
├── build/
│   ├── icon.ico             # Icon Windows multi-ukuran
│   └── icon.png             # Icon aplikasi
├── .github/workflows/
│   ├── build-windows.yml    # Auto-build x64, ia32, arm64 + SHA256SUMS + Release
│   └── deploy-pages.yml     # Auto-deploy versi Web ke GitHub Pages
└── package.json
```

## Build Lokal

Pastikan sudah menginstall **Node.js 20+**:

```bash
npm ci
npm start            # Jalankan dalam mode development
npm run dist:win     # Build Setup & Portable x64
npm run dist:win:all # Build x64, ia32, dan arm64
```

## Rilis Versi Baru

Untuk mem-build dan merilis versi `.exe` baru untuk semua arsitektur secara otomatis via GitHub Actions (pesan annotated tag akan otomatis tampil di popup **"Apa yang baru"** pada aplikasi lama):

```bash
git tag -a v1.0.5 -m "- Perbaikan tombol tutup (X) pada trailer
- Perbaikan link fitur Bagikan di aplikasi desktop
- Fitur update otomatis dalam aplikasi dengan popup perubahan"
git push origin v1.0.5
```
