# FolioStudio

**Local-first PDF, Document & Developer Toolkit — 100% client-side, zero upload.**

FolioStudio menjalankan **30 alat** (13 PDF Operations termasuk Edit PDF Studio, 6 alat Administrasi Kantor, 11 Developer Tools) langsung di browser Anda. Tidak ada berkas yang diunggah ke cloud. Bisa dipakai sebagai **Web App / PWA** maupun **server lokal via CLI**.

## Cara Pakai

### 1. Web App / PWA (Zero Install)
Buka alamat demo (Cloudflare Pages / Vercel), lalu klik **Install** pada address bar untuk memasang sebagai PWA. Setelah sekali dimuat, aplikasi **tetap berjalan offline**.

### 2. Jalankan Lokal via CLI
```bash
npx foliostudio        # jalankan sekali tanpa install
bunx foliostudio       # via bun
npm i -g foliostudio && foliostudio   # install global
```
Atau clone repositori lalu klik `start.bat` (Windows) / `./start.sh` (Mac/Linux).

CLI: `foliostudio start | stop | restart | status | logs | --port 4747 | --help`.

## Fitur

### PDF Operations (13)
Gabung PDF, Pisah PDF, Atur Halaman (drag), Kompres, **Edit PDF Studio** (teks, gambar, sorotan, bentuk, stempel, redaksi), Tanda Tangan, PDF ke Gambar, Gambar ke PDF, Watermark, Nomor Halaman, Putar, Proteksi, Ekstrak Teks.

### Office & Administrasi (6)
Kwitansi Terbilang, Studio Tanda Tangan Transparan, QR Code, Kompresor & Format Foto, Diff Checker, Office Text Tools.

### Developer Tools (11)
JWT & Bearer Inspector, UUID & Secret Generator, JSON Studio, Regex Tester, Cron Parser, Base64/URL/Auth, Hash/HMAC/Checksum, Unix Timestamp & Zone, cURL Converter, SQL Formatter & Binder, Color Picker & Contrast.

## Privasi
Semua pemrosesan dilakukan di memori browser (`pdf-lib` + `pdf.js` lokal). Tidak ada unggahan, tidak ada CDN, tidak ada server pihak ketiga.

## Lisensi
MIT © FolioStudio Contributors
