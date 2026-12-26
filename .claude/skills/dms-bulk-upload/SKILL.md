---
name: dms-bulk-upload
description: Owns DMS bulk upload - multi-file, drag and drop, folder and ZIP intake, validation, batch classification, Upload Preview, confirmation, background jobs, retry of failed items without duplicates, and the upload report. Use when building or changing any upload path, queue worker, batch state, or retry logic.
---

# DMS Bulk Upload

## Scope
Alur upload dari pemilihan file sampai laporan. Sumber: `docs/05-bulk-upload.md`.

## Responsibilities
- Empat metode masuk: multiple file, drag and drop (termasuk folder), folder (`webkitdirectory`), ZIP.
- Validasi: ekstensi, ukuran, SHA-256 (duplikat isi), integritas, kelengkapan metadata.
- Preview: tabel semua item dengan status, nama usulan, dan folder tujuan. Edit massal lewat multi-select.
- Antrean job di tabel `jobs` (PostgreSQL, `SELECT … FOR UPDATE SKIP LOCKED`). Browser tidak menunggu proses per file.
- Satu file gagal tidak menghentikan batch. Item gagal masuk daftar untuk di-retry.
- Retry tidak membuat file ganda: `upload_items.document_id` unik, dan worker memeriksa tujuan (ukuran + hash) sebelum menyalin ulang.
- Laporan: total, berhasil, gagal, perlu klasifikasi, duplikat, ukuran tersimpan; bisa diunduh sebagai CSV.

## Execution guidelines
1. Upload per file dengan 4 koneksi paralel. Putus koneksi hanya mengulang file yang belum sampai.
2. ZIP: periksa path entri (tolak `..`, path absolut), batasi jumlah entri, ukuran ekstrak, dan rasio kompresi (lihat `dms-security-audit`).
3. Item `duplicate` (isi sama) dilewati secara default; pengguna boleh tetap menyimpannya.
4. Item `pending_classification` tidak ikut konfirmasi dan tetap ada di batch.
5. Worker menulis progres yang dikirim ke UI lewat SSE. Gunakan `dms-storage-engineer` untuk transfer.

## Quality standards
- Batch 1.000 file tidak memblokir request HTTP. Waktu respons API untuk status batch tetap cepat.
- Retry dua kali pada batch yang sama tidak menambah dokumen.

## Validation checklist
- [ ] Setiap metode masuk punya test.
- [ ] Kegagalan satu item tidak menghentikan batch.
- [ ] Retry tidak membuat `documents` ganda (uji dengan jumlah baris sebelum dan sesudah).
- [ ] Laporan cocok dengan jumlah item di database.

## References
`docs/05-bulk-upload.md`, `docs/04-klasifikasi.md`, `docs/06-storage.md`.
