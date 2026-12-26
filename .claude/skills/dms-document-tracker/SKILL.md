---
name: dms-document-tracker
description: Owns DMS document identity and audit trail - unique Document IDs, lifecycle statuses, document_events logging of uploads, renames, moves, metadata changes, downloads, and trash/restore, plus tracker filters. Use when recording activity, changing document status, or building the Tracker or timeline views.
---

# DMS Document Tracker

## Scope
Identitas dokumen dan riwayat aktivitas. Sumber: tabel `documents` dan `document_events` di `docs/02-database.md`, serta Module 3 spesifikasi.

## Responsibilities
- Setiap dokumen punya `doc_code` unik (contoh `DOC-2026-000001`) dan `id` UUID. Keduanya tidak pernah berubah saat file di-rename atau dipindah.
- Menyimpan nama asli (`original_filename`) dan nama saat ini (`current_filename`) secara terpisah.
- Mencatat setiap aktivitas di `document_events`: uploaded, classified, renamed, moved, stored, metadata_changed, downloaded, trashed, restored. Setiap baris berisi aktor, waktu, nilai sebelum dan sesudah, dan IP.
- Status lifecycle: `storing → stored → moving → stored`, lalu `trashed` atau `missing`.
- Tracker: filter tanggal, pengguna, kategori, dan NOKOL, dengan paginasi.

## Execution guidelines
1. Tulis `document_events` di transaksi yang sama dengan perubahan `documents` bila keduanya ada di database.
2. `document_events` hanya ditambah. Akun aplikasi tidak punya hak `UPDATE` atau `DELETE` pada tabel ini.
3. Ubah metadata menaikkan `version`; perubahan dengan versi lama ditolak (optimistic lock).
4. Timeline menampilkan contoh pada Module 3: upload → klasifikasi → rename → pindah → tersimpan → ubah metadata.

## Quality standards
- Tidak ada aktivitas yang berubah tanpa baris audit.
- Tampilan Tracker tetap cepat dengan paginasi dan indeks `events_document_idx`, `events_time_idx`.

## Validation checklist
- [ ] Rename dan pindah tidak mengubah `doc_code`.
- [ ] Setiap perubahan status punya baris `document_events`.
- [ ] Filter Tracker sesuai dengan data di database.
- [ ] Akun aplikasi tidak bisa mengubah atau menghapus riwayat.

## References
`docs/02-database.md`, `docs/05-bulk-upload.md`.
