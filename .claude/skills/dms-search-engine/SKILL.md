---
name: dms-search-engine
description: Owns DMS metadata search - global search bar, advanced filters, pagination, and database indexing for documents, companies, and NOKOL. Use when changing search queries, filters, indexes, or when search responses are slow or scan storage.
---

# DMS Search Engine

## Scope
Pencarian dan filter. Sumber: indeks di `docs/02-database.md` dan kebutuhan pencarian di spesifikasi.

## Responsibilities
- Pencarian selalu lewat database. Tidak pernah memindai storage saat pencarian.
- Global search mencocokkan: nama file, jenis, bulan dan tahun, NOKOL, nama perusahaan.
- Filter lanjutan dapat dikombinasikan (jenis + bulan + tahun + NOKOL).
- Pagination keyset untuk daftar besar; `OFFSET` hanya untuk halaman awal.
- Menjaga indeks: `documents_name_trgm`, `companies_name_trgm`, `documents_filter_idx`, `documents_collective_idx`.

## Execution guidelines
1. Setiap query baru dijalankan dengan `EXPLAIN ANALYZE` pada data uji ±100.000 dokumen sebelum digabung.
2. Pencarian teks memakai `pg_trgm` dengan kata minimal 2 karakter. Input diparameterisasi, tidak digabung sebagai string SQL.
3. Hasil diberi batas (default 25, maksimal 100). Jumlah total dihitung terpisah dan di-cache singkat.
4. NOKOL dicocokkan persis, bukan dengan pola `%`, agar tidak mengembalikan NOKOL yang kebetulan mirip.

## Quality standards
- Respons pencarian p95 di bawah 500 ms pada data uji 100.000 dokumen.
- Setiap filter yang tersedia di UI juga bisa dipakai di API.

## Validation checklist
- [ ] Query baru memakai indeks (cek `EXPLAIN`).
- [ ] Tidak ada akses ke storage dalam jalur pencarian.
- [ ] Input pengguna diparameterisasi.
- [ ] Pencarian NOKOL 123456789 mengembalikan seluruh dokumen terkait tanpa membuka direktori.

## References
`docs/02-database.md`.
