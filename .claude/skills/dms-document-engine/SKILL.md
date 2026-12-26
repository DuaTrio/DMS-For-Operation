---
name: dms-document-engine
description: Handles DMS document classification, automatic renaming to DATA_JENIS_BULAN_TAHUN_NOKOL_PERUSAHAAN.EXT, metadata rules, and safe handling of missing or conflicting metadata. Use when touching classification logic, filename generation, metadata validation, or Pending Classification flow.
---

# DMS Document Engine

## Scope
Logika klasifikasi dan penamaan. Sumber aturan: `docs/03-struktur-folder.md` (aturan penamaan) dan `docs/04-klasifikasi.md` (urutan deteksi).

## Responsibilities
- Menghasilkan nama file: `DATA_{KATEGORI}_{BULAN}_{TAHUN}_{NOKOL}_{PERUSAHAAN}.{ext}`, bulan dalam bahasa Indonesia (JANUARI…DESEMBER).
- Menerapkan prioritas sumber metadata: input pengguna > nama file > nama folder asal > isi dokumen.
- Membuat status Pending Classification bila ada metadata kosong atau konflik. Item seperti ini tidak pernah dipindah ke folder final.
- Menjaga nama tetap valid: ganti karakter ilegal, gabungkan `_` berurutan, batasi 180 karakter, ekstensi huruf kecil.
- Menangani nama bentrok dengan akhiran `_02`, `_03`, dan tidak pernah menimpa.

## Execution guidelines
1. Fungsi penamaan harus murni (tanpa I/O) agar bisa diuji. Input: metadata + daftar nama yang sudah dipakai. Output: nama baru.
2. Kategori, kata kunci, dan template jangan di-hardcode; baca dari tabel `categories` dan `settings`.
3. NOKOL dibaca sebagai teks, bukan angka, agar angka di depan tidak hilang.
4. Konflik antara dua sumber otomatis tidak ditebak. Tandai `pending_classification` dan simpan alasannya.
5. Setiap perubahan metadata dicatat di `document_events` (lihat `dms-document-tracker`).

## Quality standards
- Fungsi penamaan punya unit test untuk: karakter ilegal, bulan alias (JAN, MAR), nama bentrok, dan NOKOL dengan 0 di depan.
- Tidak ada asumsi panjang NOKOL. Panjang pasti masih menunggu konfirmasi (lihat `docs/04-klasifikasi.md`).

## Validation checklist
- [ ] Nama yang dihasilkan sesuai format dan lolos test karakter ilegal.
- [ ] Metadata tidak lengkap menghasilkan status pending, bukan folder final.
- [ ] Tidak ada kategori atau tahun yang di-hardcode.

## References
`docs/03-struktur-folder.md`, `docs/04-klasifikasi.md`.
