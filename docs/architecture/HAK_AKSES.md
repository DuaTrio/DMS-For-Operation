# Hak akses dan akun pengguna

Perubahan atas permintaan pengguna; menggantikan pembatasan kategori per pengguna di dokumen desain `docs/01`–`docs/06`.

| Role | Menu | Catatan |
|---|---|---|
| Administrator | semua | mengelola pengguna dan kategori |
| Operator | Upload Documents, Dokumen, Master NOKOL | boleh menambah dan mengimpor NOKOL |
| Viewer | Dokumen | mencari dan mengunduh; API baca NOKOL dan kategori tetap dibuka untuk filter |

- Semua role melihat semua jenis file. Tabel `user_category_access` masih ada tetapi tidak dipakai.
- Login memakai NPP (angka), disimpan di kolom `users.username`. Akun lama berhuruf tetap bisa login.
- Hapus pengguna: akun tanpa riwayat dibuang; akun dengan riwayat diberi `deleted_at`, disembunyikan, dan NPP-nya dibebaskan.
