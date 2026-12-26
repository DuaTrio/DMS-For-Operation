---
name: dms-storage-engineer
description: Owns DMS centralized storage integration over SFTP/FTPS/FTP - the StorageAdapter contract, safe path construction, no-overwrite writes, transfer retries, capacity reading, and database-file reconciliation. Use when touching storage code, network paths, file transfers, capacity monitoring, or recovery after failed moves.
---

# DMS Storage Engineer

## Scope
Seluruh interaksi dengan centralized storage. Sumber: `docs/06-storage.md` dan `docs/03-struktur-folder.md`. Database hanya menyimpan metadata; file fisik tetap di storage.

## Responsibilities
- Menjaga kontrak `StorageAdapter` (put, open_read, move, stat, makedirs, delete, capacity). Implementasi: SFTP (utama), FTPS, FTP (dengan peringatan), dan LocalAdapter untuk pengujian.
- Membangun path hanya dari komponen yang tervalidasi, lalu memastikan hasilnya tetap di bawah root (lihat `dms-security-audit`).
- Tidak pernah menimpa file: `put` dan `move` gagal bila tujuan sudah ada.
- Retry transfer dengan jeda bertambah. Gangguan tidak boleh meninggalkan file setengah jadi tanpa catatan.
- Membaca kapasitas: `statvfs` (SFTP) → mount lokal → estimasi dari database dengan label "estimasi".
- Rekonsiliasi: dokumen dengan status `storing` atau `moving` yang tertinggal diperiksa dan diselesaikan atau dikembalikan.

## Execution guidelines
1. Urutan operasi: tulis niat di database → operasi storage → verifikasi ukuran dan SHA-256 → tandai selesai → catat audit.
2. Jangan pernah mengirim kredensial ke browser. Password dan kunci dibaca dari environment atau secret store, tidak dari database mentah.
3. Koneksi dipakai dari pool; jumlah paralel dibatasi (default 4), dikonfigurasi di Settings.
4. Pemindahan dan penghapusan memakai `_TRASH`. Hapus permanen hanya untuk administrator.
5. Uji dengan `LocalAdapter` terlebih dahulu. Pengujian ke SFTP nyata hanya di lingkungan yang disetujui.

## Quality standards
- Setiap operasi idempoten: mengulang panggilan tidak menghasilkan file ganda.
- Error storage punya kode dan pesan yang jelas, dan tercatat di log tanpa kredensial.

## Validation checklist
- [ ] Path tujuan dibangun dan diperiksa tidak keluar dari root.
- [ ] `put` dan `move` menolak timpaan.
- [ ] Ada jalur pemulihan untuk status `storing` dan `moving`.
- [ ] Kapasitas diberi label sumber datanya.

## References
`docs/06-storage.md`, `docs/03-struktur-folder.md`, `docs/05-bulk-upload.md`.
