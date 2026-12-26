# 1. System Architecture

## Gambaran

```mermaid
flowchart LR
  subgraph Klien["Browser (laptop, desktop, tablet)"]
    UI[Frontend React SPA]
  end
  subgraph Server["Server aplikasi (satu mesin di jaringan kantor)"]
    API[API FastAPI<br/>auth, RBAC, dokumen, search]
    W[Worker<br/>ekstrak, klasifikasi, rename, transfer]
    TMP[(Cache sementara<br/>dihapus setelah transfer)]
  end
  DB[(PostgreSQL<br/>metadata, indeks, audit, antrean job)]
  ST[(Centralized storage<br/>SFTP / FTPS / FTP)]

  UI -- HTTPS + SSE --> API
  API --> DB
  W --> DB
  API --> TMP
  W --> TMP
  API -- stream unduhan --> ST
  W -- upload, rename, move --> ST
```

## Pilihan teknologi (usulan)

| Lapisan | Pilihan | Alasan |
|---|---|---|
| Frontend | React + Vite + TypeScript | Tabel besar, multi-select, progres upload. Butuh Node.js (belum terpasang di komputer ini). |
| Backend | Python 3.12 + FastAPI | Python sudah terpasang; pustaka SFTP, FTPS, ZIP, Excel, dan PDF matang. |
| Database | PostgreSQL | Relasional, indeks trigram untuk pencarian, `SKIP LOCKED` untuk antrean. |
| Antrean job | Tabel di PostgreSQL | Tidak perlu Redis atau layanan tambahan. |
| Storage | `paramiko` (SFTP), `ftplib` (FTPS/FTP) | Satu antarmuka, lihat dokumen 06. |
| Realtime | Server-Sent Events | Cukup satu arah: progres batch dan dashboard. |

## Modul backend

```
backend/app/
  auth/            login, sesi, hashing Argon2, RBAC
  documents/       CRUD, rename, move, hapus, unduh
  classification/  parser nama file, pembaca isi, aturan
  uploads/         batch, validasi, preview, konfirmasi, laporan
  storage/         antarmuka StorageAdapter + implementasi
  jobs/            antrean dan worker
  audit/           pencatatan aktivitas
  dashboard/       agregasi dan status storage
  settings/        kategori, template, koneksi storage, pengguna
```

## Role

| Aksi | Administrator | Operator | Viewer |
|---|:-:|:-:|:-:|
| Lihat, cari, unduh | ✔ | ✔ (kategori diizinkan) | ✔ (kategori diizinkan) |
| Upload, ubah metadata, pindah | ✔ | ✔ (kategori diizinkan) | – |
| Hapus ke Trash | ✔ | ✔ (kategori diizinkan) | – |
| Pulihkan / hapus permanen | ✔ | – | – |
| Kategori, pengguna, storage, audit penuh | ✔ | – | – |

## Keamanan

- Password di-hash dengan Argon2id; sesi memakai cookie `HttpOnly` + `Secure`; login dibatasi percobaannya.
- Semua izin dicek di backend, bukan hanya disembunyikan di UI.
- Kredensial storage disimpan terenkripsi (kunci dari environment variable) dan tidak pernah dikirim ke browser.
- Validasi file: daftar ekstensi, batas ukuran, pemeriksaan magic bytes; pemindaian antivirus sebagai opsi.
- ZIP: tolak path `../` atau absolut, batasi jumlah entri, ukuran hasil ekstrak, dan rasio kompresi.
- Audit log hanya bisa ditambah; akun aplikasi tidak diberi hak `UPDATE`/`DELETE` pada tabelnya.

## Skalabilitas

Pagination di server, indeks database, unggah per file dengan 4 koneksi paralel, transfer ke storage lewat worker dengan pool koneksi, unduhan di-stream tanpa memuat file penuh ke memori.
