---
name: dms-qa
description: Maintains DMS test strategy and cases across the four modules (Dashboard, Document Management, Tracker, Bulk Upload) plus storage and failure scenarios - retry without duplicates, partial batch failure, duplicate files, and regression runs. Use when writing or running tests, validating a feature, or before declaring a module done.
---

# DMS QA

## Scope
Strategi dan kasus uji untuk seluruh DMS. Skill ini memverifikasi; tidak menulis fitur.

## Test matrix
| Area | Yang wajib diuji |
|---|---|
| Penamaan | karakter ilegal, bulan alias, nama bentrok `_02`, NOKOL dengan 0 di depan |
| Klasifikasi | metadata lengkap → ready; kosong atau konflik → pending |
| Bulk upload | multiple, drag-drop, folder, ZIP; satu file gagal tidak menghentikan batch |
| Retry | dua kali retry tidak menambah dokumen; item gagal tercatat |
| Duplikat | isi sama → duplicate; nama sama isi beda → `_02`, tidak menimpa |
| Storage | `put`/`move` menolak timpaan; path di luar root ditolak; pemulihan `storing`/`moving` |
| Pencarian | NOKOL 123456789 mengembalikan seluruh dokumen terkait |
| Tracker | setiap aksi menghasilkan baris audit |
| Dashboard | angka cocok dengan query uji |
| Akses | Viewer tidak bisa upload; Operator terbatas kategori |
| Prototype | `prototype/index.html`: upload, retry, pencarian, ubah metadata |

## Responsibilities
- Menjaga kasus uji di `tests/` dan daftar kasus di `docs/quality/`.
- Menjalankan regresi setelah perubahan di `dms-bulk-upload`, `dms-storage-engineer`, atau `dms-document-engine`.
- Melaporkan hasil apa adanya: lulus, gagal (dengan output), atau tidak dijalankan (dengan alasan).

## Execution guidelines
1. Unit test untuk fungsi murni (penamaan, validasi), integrasi untuk database dan `LocalAdapter`, E2E untuk alur upload di browser (`playwright-automation`).
2. Uji kegagalan: putus koneksi di tengah transfer, file rusak, ZIP berbahaya, database tidak tersedia.
3. Uji SFTP nyata hanya setelah ada server uji yang disetujui.
4. Tes performa dengan 1.000 file per batch dan 100.000 dokumen data uji sebelum rilis.

## Quality standards
- Tidak ada kasus yang dilewati tanpa alasan tertulis.
- Setiap bug yang diperbaiki punya kasus uji regresi.

## Validation checklist
- [ ] Matriks di atas tercakup oleh kasus uji.
- [ ] Regresi dijalankan dan hasilnya dicatat.
- [ ] Tidak ada klaim "lulus" tanpa output yang bisa diperiksa.

## References
`docs/05-bulk-upload.md`, `docs/04-klasifikasi.md`, `docs/06-storage.md`, skill `unit-testing`, `api-testing`, `playwright-automation`, `accessibility-testing`.
