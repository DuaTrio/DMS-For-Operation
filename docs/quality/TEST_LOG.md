# Test Log

## Tahap 1 - backend (2026-12-25)

Perintah: `.\.venv\Scripts\python -m pytest -q` di `backend\`
Hasil: **26 passed**, sekitar 68 detik (sebagian besar karena hashing Argon2id pada setiap login di fixture).

| Area | Tes |
|---|---|
| Autentikasi | cookie HttpOnly + SameSite=Strict; pesan gagal login sama untuk user salah dan password salah; lockout setelah 3 gagal; logout mencabut sesi; endpoint terlindungi menolak tanpa login; menonaktifkan pengguna mencabut sesinya |
| RBAC & kategori | Operator dan Viewer tidak bisa membuat kategori; kode dinormalisasi; karakter ilegal ditolak; Operator hanya melihat kategori yang diizinkan dan aktif |
| Admin terakhir | akun sendiri tidak bisa diturunkan; admin aktif terakhir dilindungi |
| Password | kebijakan minimal 12 karakter; disimpan sebagai Argon2id; tidak muncul di log audit |
| NOKOL | angka 0 di depan dipertahankan; non-digit dan panjang salah ditolak; duplikat ditolak; satu perusahaan bisa punya banyak NOKOL; pencarian awalan; Operator tidak bisa menulis |
| Impor CSV | baris salah dilaporkan dengan nomor baris dan baris lain tetap diproses; nama perusahaan dirapikan; header wajib; ukuran berkas dibatasi |
| Audit | login gagal, login berhasil, pembuatan kategori dan perusahaan tercatat |

Smoke test server: `GET /api/health` → `{"status":"ok"}`; `GET /api/auth/me` tanpa login → 401.

Belum diuji: frontend, PostgreSQL, impor lewat HTTP nyata, perintah `create-admin` secara interaktif.

## Tahap 2 - bulk upload (2026-12-25)

`pytest`: **53 passed** (26 tahap 1 + 27 tahap 2).

Uji server sungguhan (uvicorn, SQLite file, worker aktif, 4 upload paralel, 1.000 file + ZIP 20 file, semua bernama dasar sama), dua kali:

| | Run 1 | Run 2 |
|---|---|---|
| Upload 1.000 file | 61,6 dtk | 81,0 dtk |
| Konfirmasi | 0,06 dtk | 0,06 dtk |
| Pemrosesan 1.010 file | 72,7 dtk | 61,2 dtk |
| Hasil | 1.010 tersimpan, 10 duplikat, 0 sisa staging, 1.010 nama unik, 0 error | sama |

Ditemukan dan diperbaiki selama uji:
1. Error 500 sesekali saat upload paralel di Windows (`Path.resolve()` saat folder sedang dibuat).
2. `database is locked` karena konfirmasi mengevaluasi ulang seluruh batch dalam satu transaksi.

Belum diuji: PostgreSQL, worker terpisah, lebih dari satu proses server, file besar (dekat 50 MB), drag-and-drop dari browser.

## Frontend tahap 1-2 (2026-12-25)

`npm test`: 3 passed. `npm run build` (termasuk pemeriksaan tipe): berhasil. `pytest`: 54 passed.

Uji di browser dengan backend sungguhan dan data sementara: login; upload file dengan status siap, perlu klasifikasi, duplikat, dan tidak valid; edit massal; konfirmasi; 6 file tersimpan dengan nama dan folder benar; isi laporan CSV; tambah NOKOL dan impor CSV; tambah kategori; tambah pengguna dan akses kategori; menu dan kategori Operator; tampilan 375 px.

Ditemukan dan diperbaiki: file yang dipilih saat kiriman sebelumnya masih berjalan diabaikan tanpa pesan.

Belum diuji di browser: drag and drop, pilih folder, unggah ZIP, tombol retry dan batal, paginasi lebih dari satu halaman, batch ribuan file.

## Logo dan animasi (2026-12-25)

Logo MODA, BNI, dan SIMPONI dipasang dari paket logo yang diberikan pengguna; warna mengikuti `warna.md` MODA. Animasi memakai CSS saja dan dimatikan bila sistem meminta gerak dikurangi.

`npm run build` berhasil, `npm test` 3 passed. Di browser: logo termuat di login dan menu; upload file uji; tampilan drag di atas area unggah; lebar 375 px tanpa scroll horizontal pada halaman. Belum diuji: mode gerak dikurangi, drag and drop file asli, browser selain panel bawaan.
