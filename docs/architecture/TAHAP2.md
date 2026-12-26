# Catatan Implementasi Tahap 2

## API upload (peran: admin, operator)
| Endpoint | Fungsi |
|---|---|
| `POST /api/uploads` | buat batch (`source`: files, folder, zip) |
| `POST /api/uploads/{id}/files` | satu file; form `relative_path`, `client_ref` (agar kirim ulang aman) |
| `POST /api/uploads/{id}/zip` | unggah ZIP |
| `GET /api/uploads/{id}` , `/items` | ringkasan dan preview (paginasi) |
| `PATCH /api/uploads/{id}/items` | edit massal, atau `keep_duplicate` |
| `POST /api/uploads/{id}/confirm` , `/retry` , `/cancel` | proses, ulangi yang gagal, batalkan |
| `GET /api/uploads/{id}/report.csv` | laporan |

## Penyimpangan dari docs/01–06
| Desain | Saat ini | Rencana |
|---|---|---|
| Tabel `jobs` | `upload_items` sekaligus menjadi antrean | tambah `jobs` bila ada jenis pekerjaan lain |
| Progres lewat SSE | klien melakukan polling ringkasan batch | bersama frontend |
| Klasifikasi membaca isi dokumen | hanya nama file dan folder | menyusul |
| Template dan batas di tabel `settings` | variabel environment `DMS_*` | menu Settings |
| SFTP/FTPS | hanya `LocalAdapter` | tahap 4 |
| Skema `docs/02` (indeks trigram, `inet`, dsb.) | skema dibuat `create_all`, tanpa migrasi | tambahkan Alembic sebelum ada data nyata |

## Batasan yang diketahui
- Batas ukuran file diperiksa setelah server menerima isinya. Di produksi, batasi juga ukuran request di reverse proxy.
- Mencari akhiran nama bebas memuat semua nama dengan awalan sama. Cukup untuk ribuan file; perlu ditinjau bila puluhan ribu.
- Tidak ada pemindaian antivirus.
- Staging batch yang ditinggalkan tidak dibersihkan otomatis.
