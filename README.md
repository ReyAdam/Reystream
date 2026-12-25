# Reystream Desktop (Windows)

Aplikasi desktop Windows untuk **Reystream** (dibangun dengan [Electron](https://www.electronjs.org/)), membungkus web app streaming film & series HTML/CSS/JS menjadi aplikasi `.exe` siap pakai dengan pemblokir popup bawaan.

## Fitur Desktop

- **Installer & Portable `.exe`** untuk Windows 64-bit (`x64`)
- **Pemblokir Popup & Redirect Iklan Otomatis**: popup iklan dari iframe pihak ketiga diblokir di level Electron (`setWindowOpenHandler` & `will-navigate`), sementara tautan sosial resmi (WhatsApp, Telegram, Facebook, X, Instagram) dibuka di browser default.
- **Server Lokal Internal (`127.0.0.1`)**: menjamin `localStorage`, sesi akun Supabase, dan embed YouTube berjalan lancar (menghindari Error 153 akibat protokol `file://`).
- **Menyimpan Ukuran & Posisi Jendela** otomatis.
- **Single-Instance Lock**: mencegah aplikasi terbuka ganda.
- **Pintasan Keyboard**:
  - `F11` — Fullscreen / keluar fullscreen
  - `F5` / `Ctrl+R` — Muat ulang halaman
  - `Ctrl+Shift+I` — DevTools

## Download

Buka tab **Releases** di repositori GitHub ini, lalu unduh salah satu file:

- `Reystream-Setup-1.0.0.exe` — Installer Windows (membuat shortcut Desktop & Start Menu)
- `Reystream-Portable-1.0.0.exe` — Versi portable (langsung jalankan tanpa install)

> **Catatan Windows SmartScreen**: karena file `.exe` belum di-sign dengan sertifikat code-signing berbayar, Windows mungkin menampilkan *"Windows protected your PC"*. Klik **More info** → **Run anyway** untuk menjalankan aplikasi.

## Struktur Proyek

```text
reystream/
├── app/                   # Source code web app Reystream (HTML, CSS, JS, assets)
├── electron/
│   ├── main.js            # Proses utama Electron + server lokal + blokir popup
│   └── preload.js         # Preload bridge aman
├── build/
│   ├── icon.ico           # Icon Windows multi-ukuran
│   └── icon.png           # Icon aplikasi
├── .github/workflows/
│   └── build-windows.yml  # Auto-build .exe di GitHub Actions
└── package.json
```

## Build Sendiri (Lokal)

Pastikan sudah menginstall **Node.js 20+**:

```bash
npm install
npm start          # Jalankan dalam mode development
npm run dist:win   # Build NSIS Setup & Portable .exe ke folder dist/
```

## Build Otomatis via GitHub Actions

1. Upload seluruh folder ini ke repositori GitHub (folder `node_modules/` dan `dist/` otomatis diabaikan oleh `.gitignore`).
2. Setiap push ke branch `main`, GitHub Actions akan otomatis mem-build file `.exe` di tab **Actions** → **Artifacts**.
3. Untuk membuat **Release** dengan tombol download publik:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
   GitHub Actions akan otomatis membuat halaman Release dan melampirkan kedua file `.exe`.

## Konfigurasi

Pengaturan endpoint TMDB, Supabase, URL Web App keluhan, dan daftar server streaming berada di `app/js/config.js`.
