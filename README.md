# Reystream (Web & Desktop Windows)

**Reystream** adalah aplikasi streaming film & series berbasis HTML/CSS/JS yang tersedia dalam dua versi sekaligus di repositori ini:

- **Versi Web:** [[https://reyadam.github.io/Reystream/](https://reystream-topaz.vercel.app)]([https://reyadam.github.io/Reystream/](https://reystream-topaz.vercel.app))
- **Aplikasi Desktop Windows (`.exe`):** dibangun dengan [Electron](https://www.electronjs.org/) lengkap dengan pemblokir popup bawaan.

## Download Versi Windows

Buka halaman [Releases v1.0.0](https://github.com/ReyAdam/Reystream/releases/tag/v1.0.0) dan unduh salah satu file:

- [`Reystream-Setup-1.0.0.exe`](https://github.com/ReyAdam/Reystream/releases/download/v1.0.0/Reystream-Setup-1.0.0.exe) — Installer Windows 64-bit (membuat shortcut Desktop & Start Menu)
- [`Reystream-Portable-1.0.0.exe`](https://github.com/ReyAdam/Reystream/releases/download/v1.0.0/Reystream-Portable-1.0.0.exe) — Versi portable (langsung jalankan tanpa install)

> **Catatan Windows SmartScreen**: karena file `.exe` belum di-sign dengan sertifikat code-signing berbayar, Windows mungkin menampilkan *"Windows protected your PC"*. Klik **More info** → **Run anyway** untuk menjalankan aplikasi.

## Fitur Desktop

- **Pemblokir Popup & Redirect Iklan Otomatis**: popup iklan dari iframe pihak ketiga diblokir di level Electron (`setWindowOpenHandler` & `will-navigate`), sementara tautan sosial resmi (WhatsApp, Telegram, Facebook, X, Instagram, GitHub) dibuka di browser default.
- **Server Lokal Internal (`127.0.0.1`)**: menjamin `localStorage`, sesi akun Supabase, dan embed YouTube berjalan lancar (menghindari Error 153 akibat protokol `file://`).
- **Menyimpan Ukuran & Posisi Jendela** otomatis.
- **Single-Instance Lock**: mencegah aplikasi terbuka ganda.
- **Pintasan Keyboard**:
  - `F11` — Fullscreen / keluar fullscreen
  - `F5` / `Ctrl+R` — Muat ulang halaman
  - `Ctrl+Shift+I` — DevTools

## Struktur Proyek

```text
Reystream/
├── app/                     # Source code versi Web (otomatis di-deploy ke GitHub Pages)
├── electron/
│   ├── main.js              # Proses utama Electron + server lokal + blokir popup
│   └── preload.js           # Preload bridge aman
├── build/
│   ├── icon.ico             # Icon Windows multi-ukuran
│   └── icon.png             # Icon aplikasi
├── .github/workflows/
│   ├── build-windows.yml    # Auto-build .exe Windows di GitHub Actions
│   └── deploy-pages.yml     # Auto-deploy versi Web ke GitHub Pages
└── package.json
```

## Build Lokal (Windows Desktop)

Pastikan sudah menginstall **Node.js 20+**:

```bash
npm install
npm start          # Jalankan dalam mode development
npm run dist:win   # Build NSIS Setup & Portable .exe ke folder dist/
```

## Rilis Versi Baru

Untuk mem-build dan merilis versi `.exe` baru secara otomatis via GitHub Actions:

```bash
git tag v1.0.1
git push origin v1.0.1
```

## Konfigurasi

Pengaturan endpoint TMDB, Supabase, URL Web App keluhan, dan daftar server streaming berada di `app/js/config.js`.
