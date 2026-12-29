# DMS - Centralized Document Management System

## Ringkasan
Aplikasi pusat pengelolaan dokumen perusahaan: klasifikasi otomatis, penamaan otomatis, bulk upload, pencarian metadata, tracking, dan monitoring storage. File fisik berada di centralized storage (SFTP/FTPS/FTP); database hanya menyimpan metadata, indeks, dan audit.

## Status proyek
- Tahap saat ini: **tahap 1–2 selesai (backend dan frontend); tahap 3 sebagian (halaman Dokumen) sudah dibangun**. Dokumen desain ada di `docs/01`–`docs/06`, prototype di `prototype/index.html`.
- Stack yang **disetujui**: React + Vite + TypeScript (frontend, di `frontend/`), Python 3.12 + FastAPI (backend), PostgreSQL (database, belum dipakai; pengembangan memakai SQLite). Antrean job saat ini memakai tabel `upload_items`.
- **Tahap 1 (backend) selesai:** login dengan Argon2id dan sesi server-side, RBAC (admin/operator/viewer), kategori dinamis, master perusahaan dan NOKOL (termasuk impor CSV), dan audit log.
- **Tahap 2 (backend) selesai:** bulk upload per file dan ZIP, validasi isi file, klasifikasi dari nama file dan folder, preview, edit massal, konfirmasi, worker, retry, batal, laporan CSV, rename ke storage lokal. Penyimpangan dari desain: `docs/architecture/TAHAP2.md`.
- **Frontend tahap 1–2 selesai:** login, upload massal, Master NOKOL, Kategori, Pengguna. Halaman Dokumen (cari, filter, unduh) sudah ada; Dashboard dan Tracker belum ada. Router memakai hash, tanpa pustaka tambahan. Token warna dan ukuran ada di `frontend/src/styles.css`; keputusan UI di `docs/MODA_UI_UX_FINISHER.md`.
- Git repository lokal di branch `main`. File uji di `simulasi/0*/` tidak masuk git; buat ulang dengan `python simulasi/buat_file_uji.py`.

## Identitas aplikasi
- Nama aplikasi: **SEDIA** (Sistem Elektronik Dokumen, Informasi, dan Arsip). Selalu huruf besar; dalam kalimat tulis "aplikasi SEDIA".
- MODA adalah aplikasi lain. Jangan memakai nama, logo, atau warna toska MODA di sini. Dokumen lama di `docs/` masih menyebut MODA.
- Warna utama navy `#12324a`, aksen oranye `#d45c27`. Token di `frontend/src/styles.css` berlaku; tabel warna di skill `dms-ui-ux` dan `prototype/` memuat warna lama.
- Logo ada di `frontend/public/brand/`. Laci tengah selalu bergeser ke kanan.

## Arsitektur
Lihat `docs/01-arsitektur.md`. Pisahkan frontend, backend, database, dan storage. Modul backend: `auth`, `documents`, `classification`, `uploads`, `storage`, `jobs`, `audit`, `dashboard`, `settings`.

## Konvensi folder
- Struktur storage: `{KATEGORI}/{TAHUN}/{NOKOL}`; nama file `{KATEGORI}_{NOKOL}_{BULAN} {TAHUN}_{PERUSAHAAN}[_{KETERANGAN}].{ext}`. Diubah atas permintaan pengguna; `docs/03` masih memuat susunan lama.
- Kategori, kata kunci, dan template **tidak boleh di-hardcode**; baca dari database/settings.
- Jangan pernah menimpa file. Nama bentrok memakai akhiran `_02`.

## Skill yang tersedia
Skill proyek ada di `.claude/skills/`. Daftar lengkap di `docs/SKILL_REGISTRY.md`.

Pemakaian per tugas:
- Penamaan dan klasifikasi → `dms-document-engine`
- Storage → `dms-storage-engineer` (+ `dms-security-audit`)
- Upload massal → `dms-bulk-upload` (+ `dms-document-engine`, `dms-storage-engineer`, `dms-security-audit`, `dms-qa`)
- UI → `dms-ui-ux` (+ `unslop` untuk audit layar, `web-accessibility-a11y`)
- Pencarian → `dms-search-engine`; Tracker → `dms-document-tracker`; Dashboard → `dms-dashboard`
- Review keamanan → `dms-security-audit`; pengujian → `dms-qa`
- Struktur proyek → `dms-project-mapper`

Skill adalah instruksi, bukan agen otonom. Jangan mengklaim pekerjaan paralel kecuali memang dijalankan.

## Konvensi kode
- Pemisahan modul seperti di atas; logika bisnis tidak masuk ke lapisan HTTP.
- Fungsi penamaan dan validasi dibuat murni agar mudah diuji.
- Tidak ada rahasia di kode, log, atau respons. Kredensial storage dari environment.

## Keamanan (wajib)
- Password: Argon2id. Cookie sesi: `HttpOnly`, `Secure`.
- RBAC diperiksa di backend untuk setiap endpoint. Peran: Administrator (semua), Operator (upload, riwayat upload, dokumen, management NOKOL), Viewer (dokumen saja). Semua peran melihat semua kategori; login memakai NPP (angka). Lihat `docs/architecture/HAK_AKSES.md`.
- Validasi upload, ZIP aman (tanpa `..`/path absolut, batas jumlah dan ukuran), dan cegah path traversal.
- Aksi penting masuk audit log yang tidak bisa diubah oleh akun aplikasi.

## Testing
Wajib sebelum modul dianggap selesai: unit test (penamaan, validasi), integrasi (database, `LocalAdapter`), E2E (alur upload). Matriks lengkap di skill `dms-qa`. Belum ada perintah test; tambahkan di sini setelah dijalankan.

## Commit & perubahan
- Tidak commit atau push kecuali diminta.
- Jangan mengubah `docs/01`–`docs/06` tanpa alasan; tambahkan dokumen baru di subfolder `docs/` yang sesuai.

## Perintah yang sudah terverifikasi
Semua dijalankan dari folder `backend\` dengan PowerShell (Windows, Python 3.12).

Pasang dependensi:
```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
```

Jalankan tes backend (65 tes, lulus):
```powershell
.\.venv\Scripts\python -m pytest -q
```

Jalankan server pengembangan (memakai SQLite `backend\dms_dev.db` dan storage `backend\storage_dev`; worker upload ikut berjalan; `GET /api/health` mengembalikan `ok`):
```powershell
.\.venv\Scripts\python -m uvicorn --factory app.main:create_app --port 8000
```

Worker terpisah (belum dijalankan; set `DMS_EMBEDDED_WORKER=false` pada server):
```powershell
.\.venv\Scripts\python -m app.cli worker
```

Membuat administrator pertama (interaktif, meminta password; belum dijalankan):
```powershell
.\.venv\Scripts\python -m app.cli create-admin --username 0000
```

Frontend, dari folder `frontend\` (Node.js 26):
```powershell
npm install
```
```powershell
npm test
```
```powershell
npm run build
```
Server pengembangan di http://localhost:5173, meneruskan `/api` ke backend port 8000 (atau `DMS_API`):
```powershell
npm run dev
```

Variabel konfigurasi memakai awalan `DMS_` (`DMS_DATABASE_URL`, `DMS_COOKIE_SECURE`, dll.). Tanpa HTTPS, set `DMS_COOKIE_SECURE=false` hanya untuk pengembangan lokal.

Belum terverifikasi: PostgreSQL (belum terpasang), penyajian hasil build frontend di produksi, worker terpisah.
