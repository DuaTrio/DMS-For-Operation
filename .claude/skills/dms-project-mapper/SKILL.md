---
name: dms-project-mapper
description: Maps the DMS project structure (frontend, backend, database, storage), module dependencies, and architectural drift. Use when asked to explain the codebase, check where code belongs, update architecture docs, or detect inconsistencies between the design docs and the implementation.
---

# DMS Project Mapper

## Scope
Peta arsitektur keseluruhan DMS. Sumber kebenaran desain: `docs/01-arsitektur.md` sampai `docs/06-storage.md`. Skill ini menjaga agar kode dan dokumen tetap sesuai.

## Responsibilities
- Memetakan modul backend (`auth`, `documents`, `classification`, `uploads`, `storage`, `jobs`, `audit`, `dashboard`, `settings`) dan frontend yang sesuai.
- Mencatat dependensi antarmodul. Aturan: `storage` tidak boleh diimpor oleh modul UI; `documents` dan `uploads` boleh memanggil `storage` hanya lewat `StorageAdapter`.
- Mendeteksi drift: tabel atau kolom database yang tidak ada di `docs/02-database.md`, folder yang tidak sesuai template di `docs/03-struktur-folder.md`, atau status yang tidak ada di diagram `docs/05-bulk-upload.md`.
- Memperbarui `docs/architecture/` bila struktur berubah. Jangan menghapus isi dokumen 01–06.

## Execution guidelines
1. Baca `docs/01-arsitektur.md` dan `docs/02-database.md` sebelum memberi peta.
2. Gunakan `Glob`/`Grep` untuk memeriksa kode nyata. Jangan menyimpulkan struktur dari ingatan.
3. Laporkan hanya yang bisa dibuktikan: path file dan baris.
4. Jika stack belum ada di kode (saat ini belum ada kode aplikasi), tandai sebagai "belum diimplementasi", bukan sebagai fakta.

## Quality standards
- Setiap klaim memiliki path. Setiap drift punya rekomendasi perbaikan dan pemilik (modul).
- Peta tidak memuat nilai rahasia (password, host, kunci).

## Validation checklist
- [ ] Modul yang dilaporkan ada di kode atau ditandai "belum ada".
- [ ] Dependensi yang dilanggar disebut beserta file-nya.
- [ ] Dokumen arsitektur diperbarui tanpa menghapus isi lama.

## References
`docs/01-arsitektur.md`, `docs/02-database.md`, `docs/03-struktur-folder.md`, `docs/architecture/`.
