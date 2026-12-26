# Development Workflow - DMS

## 1. Siklus pengembangan
1. **Desain** - perubahan arsitektur dicatat di `docs/` (lihat `dms-project-mapper`).
2. **Implementasi per modul** - urutan: Penamaan → Storage → Upload massal → Dokumen & Tracker → Pencarian → Dashboard → Settings.
3. **Verifikasi** - `dms-qa` menjalankan matriks uji.
4. **Tinjauan keamanan** - `dms-security-audit` untuk setiap perubahan auth, upload, storage, atau settings.
5. **Rilis** - hanya setelah gerbang kualitas di bawah lolos.

## 2. Koordinasi skill
- Satu tugas dapat memanggil beberapa skill. Contoh bulk upload: `dms-bulk-upload`, `dms-document-engine`, `dms-storage-engineer`, `dms-security-audit`, `dms-qa`.
- Jika dua skill memberi instruksi berbeda, `CLAUDE.md` dan dokumen di `docs/01`–`06` menjadi acuan. Perbedaan dicatat dan diselesaikan sebelum kode ditulis.
- Skill adalah instruksi. Jangan mengklaim agen berjalan paralel kecuali memang dijalankan.

## 3. Gerbang kualitas
| Gerbang | Syarat |
|---|---|
| Sebelum kode | Desain modul sesuai `docs/`; tidak ada hardcode kategori atau template |
| Sebelum merge | Unit test lulus; tidak ada rahasia di diff; RBAC diperiksa |
| Sebelum rilis | E2E alur upload lulus; uji retry tanpa duplikat; uji path traversal; regresi lulus |
| Sebelum produksi | Backup storage dan database terjadwal; log audit aktif; kredensial dari environment |

## 4. Tinjauan kode
- Setiap perubahan dibaca oleh orang kedua sebelum digabung.
- Pemeriksaan wajib: penamaan dan klasifikasi, penanganan timpaan, validasi path, izin per peran, dan log audit.
- Komentar tinjauan harus menyebut file dan baris.

## 5. Ekspektasi pengujian
- Fungsi penamaan dan validasi: unit test.
- Database dan storage: integrasi dengan `LocalAdapter` dan database uji.
- Alur upload: E2E di browser (`playwright-automation`).
- Performa: 1.000 file per batch, 100.000 dokumen data uji.
- Setiap bug yang diperbaiki mendapat kasus regresi.

## 6. Keamanan dan rahasia
- Tidak ada kredensial di repository atau log.
- Dependensi diperiksa sebelum rilis.
- Pengujian terhadap sistem nyata hanya dengan persetujuan.
