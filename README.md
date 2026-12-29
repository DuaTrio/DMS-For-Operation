# DMS for Operation

Aplikasi web untuk mengelola dokumen operasional SIMPONI DPLK: file diunggah massal, dikenali dari nama file dan foldernya, diganti nama sesuai aturan, lalu disimpan ke folder yang rapi. Database hanya menyimpan metadata dan audit.

Di tampilan aplikasi, nama yang dipakai adalah **SEDIA** (Sistem Elektronik Dokumen, Informasi, dan Arsip).

## Status

| Bagian | Keadaan |
|---|---|
| Login, peran (Administrator, Operator, Viewer), manajemen pengguna | Selesai |
| Kategori, master perusahaan dan NOKOL (termasuk impor CSV) | Selesai |
| Upload massal (file, folder, ZIP), preview, edit massal, konfirmasi, retry, laporan CSV | Selesai |
| Halaman Dokumen: cari, filter, unduh | Selesai |
| Dashboard, Tracker | Belum dibuat |
| Penyimpanan SFTP/FTPS | Belum dibuat; file disimpan di folder lokal |
| PostgreSQL | Belum diuji; pengembangan memakai SQLite |

Aplikasi ini belum siap dipakai di produksi.

## Cara kerja upload

1. Pengguna mengunggah file, folder, atau ZIP (`xlsx`, `xls`, `csv`, `pdf`, `docx`, maksimal 50 MB per file).
2. Jenis dokumen, bulan, tahun, dan NOKOL dibaca dari nama file dan nama folder.
3. Bila petunjuknya kurang atau bertentangan, nilainya tidak ditebak. File berstatus **Perlu klasifikasi** sampai dilengkapi.
4. Preview menampilkan nama baru dan folder tujuan. Setelah dikonfirmasi, file dipindahkan.

```
{KATEGORI}/{TAHUN}/{NOKOL}/{KATEGORI}_{NOKOL}_{BULAN} {TAHUN}_{PERUSAHAAN}[_{KETERANGAN}].{ext}
```

File yang sudah ada tidak pernah ditimpa: nama yang bentrok mendapat akhiran `_02`. Isi yang sama ditandai sebagai duplikat.

## Teknologi

- **Backend:** Python 3.12, FastAPI, SQLAlchemy, SQLite
- **Frontend:** React, Vite, TypeScript
- **Keamanan:** password Argon2id, sesi di sisi server dengan cookie `HttpOnly`, pemeriksaan peran di backend, validasi isi file dan ZIP, audit log

## Menjalankan di komputer sendiri

Petunjuk ini untuk Windows (PowerShell).

### Kebutuhan

- Python 3.12
- Node.js 22.12 atau lebih baru (diuji dengan 26)
- Git yang mendukung repository SHA-256 (diuji dengan 2.52)

### Instalasi

```powershell
git clone https://github.com/DuaTrio/DMS-For-Operation.git
```

```powershell
cd DMS-For-Operation\backend
```

```powershell
python -m venv .venv
```

```powershell
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
```

Buat akun administrator pertama. Password diminta lewat prompt, minimal 8 karakter dengan huruf kapital, huruf kecil, angka, dan simbol:

```powershell
.\.venv\Scripts\python -m app.cli create-admin --username 0000
```

```powershell
cd ..\frontend
```

```powershell
npm install
```

```powershell
cd ..
```

### Menjalankan

```powershell
.\start-dev.cmd
```

Backend (port 8000) dan frontend (port 5173) terbuka di jendela masing-masing. Buka http://localhost:5173.

Di database baru, isi dulu **Kategori** dan **Management Nokol**, atau pakai data contoh di bawah. Tanpa keduanya semua file berstatus Perlu klasifikasi.

`start-dev.cmd` mematikan syarat HTTPS pada cookie (`DMS_COOKIE_SECURE=false`). Itu hanya untuk pengembangan lokal.

## Mencoba dengan data contoh

Semua datanya karangan. Jalankan setelah akun administrator dibuat.

Isi kategori, NOKOL, dan akun uji Operator serta Viewer (dari folder `backend`). Password akun uji dibuat acak dan disimpan di `simulasi\AKUN_UJI.txt`:

```powershell
.\.venv\Scripts\python ..\simulasi\isi_data_contoh.py
```

Buat file uji (dari folder utama proyek):

```powershell
python simulasi\buat_file_uji.py
```

Skenario dan hasil yang diharapkan ada di [simulasi/PANDUAN.md](simulasi/PANDUAN.md).

## Pengujian

Backend, dari folder `backend`:

```powershell
.\.venv\Scripts\python -m pytest -q
```

Frontend, dari folder `frontend`:

```powershell
npm test
```

```powershell
npm run build
```

Catatan hasil uji ada di [docs/quality/TEST_LOG.md](docs/quality/TEST_LOG.md).

## Konfigurasi

Diatur lewat variabel environment berawalan `DMS_` atau file `backend\.env` (tidak masuk git). Daftar lengkap ada di [backend/app/config.py](backend/app/config.py).

| Variabel | Bawaan | Kegunaan |
|---|---|---|
| `DMS_DATABASE_URL` | `sqlite:///./dms_dev.db` | Lokasi database |
| `DMS_STORAGE_ROOT` | `./storage_dev` | Folder penyimpanan file |
| `DMS_COOKIE_SECURE` | `true` | Cookie hanya dikirim lewat HTTPS |
| `DMS_MAX_FILE_BYTES` | 50 MB (dalam byte) | Batas ukuran per file |
| `DMS_MAX_FAILED_LOGINS` | `5` | Percobaan login sebelum akun dikunci |

## Struktur folder

```
backend/     API, worker upload, dan tes
frontend/    Antarmuka web
docs/        Rancangan: arsitektur, database, folder, klasifikasi, upload, storage
prototype/   Purwarupa tampilan
simulasi/    Skrip data contoh, pembuat file uji, dan panduannya
.claude/     Instruksi (skill) untuk Claude Code
```

## Pihak ketiga

- Sebagian folder di `.claude/skills` adalah karya pihak lain berlisensi MIT atau CC BY 4.0. Sumber dan lisensinya tercatat di [docs/SKILL_REGISTRY.md](docs/SKILL_REGISTRY.md).
- Logo BNI dan BNI Simponi adalah milik pemegang mereknya.

Proyek ini belum memiliki lisensi sendiri.
