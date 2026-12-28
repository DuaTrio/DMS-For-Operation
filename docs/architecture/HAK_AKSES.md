# Hak akses dan akun pengguna

Perubahan atas permintaan pengguna; menggantikan pembatasan kategori per pengguna di dokumen desain `docs/01`–`docs/06`.

| Role | Menu | Catatan |
|---|---|---|
| Administrator | semua | mengelola pengguna dan kategori |
| Operator | Upload Documents, Riwayat Upload (unggahan sendiri), Dokumen, Management Nokol | boleh menambah dan mengimpor NOKOL |
| Viewer | Dokumen | mencari dan mengunduh; API baca NOKOL dan kategori tetap dibuka untuk filter |

- Semua role melihat semua jenis file. Tabel `user_category_access` masih ada tetapi tidak dipakai.
- Login memakai NPP (angka), disimpan di kolom `users.username`. Akun lama berhuruf tetap bisa login.
- Hapus pengguna: akun tanpa riwayat dibuang; akun dengan riwayat diberi `deleted_at`, disembunyikan, dan NPP-nya dibebaskan.
- Riwayat Upload: ubah penamaan (nama disusun ulang dari jenis, periode, NOKOL, keterangan) dan hapus. Operator hanya untuk unggahannya sendiri. Hapus tidak memusnahkan file; dipindah ke `_TERHAPUS/{id}/` dan status dokumen menjadi `deleted`.

## Management NOKOL

- Ganti nama perusahaan dan unduh Excel: Administrator dan Operator.
- Nonaktifkan atau aktifkan NOKOL: hanya Administrator. NOKOL tidak pernah dihapus.
- NOKOL nonaktif tidak bisa dipakai untuk upload baru; dokumen lama tidak berubah.
- Ganti nama perusahaan tidak mengubah nama file yang sudah tersimpan.
