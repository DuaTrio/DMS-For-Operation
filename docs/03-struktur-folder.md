# 3. Folder Structure Design

## Template yang dapat dikonfigurasi

```
folder   : {KATEGORI}/{TAHUN}/{PERUSAHAAN}
nama file: DATA_{KATEGORI}_{BULAN}_{TAHUN}_{NOKOL}_{PERUSAHAAN}.{ext}
```

Token tersedia: `{KATEGORI} {TAHUN} {BULAN} {NOKOL} {PERUSAHAAN}`. Mengubah template hanya berlaku untuk dokumen baru; pemindahan dokumen lama adalah job terpisah yang harus dijalankan administrator secara sadar.

## Contoh

```
/ROOT_STORAGE
  /BUREKOL
    /2026
      /PT_MAJU_JAYA
        DATA_BUREKOL_JANUARI_2026_123456789_PT_MAJU_JAYA.xlsx
        DATA_BUREKOL_JANUARI_2026_123456789_PT_MAJU_JAYA_02.xlsx
  /MAINTENANCE/2026/...
  /SETORAN/2026/...
  /SPLIT/2026/...
  /_STAGING/{batch_id}/{item_id}     file menunggu konfirmasi
  /_TRASH/{document_id}/             dokumen yang dihapus
```

Perusahaan dengan beberapa nomor kolektif berbagi satu folder; nomor kolektif terlihat di nama file. Alternatif: `{KATEGORI}/{TAHUN}/{NOKOL}_{PERUSAHAAN}` bila ingin satu folder per nomor kolektif.

## Aturan penamaan

1. Huruf besar; spasi menjadi `_`; titik pada "PT." dibuang.
2. Karakter `\ / : * ? " < > |` dan karakter kontrol diganti `_`; `_` berurutan digabung.
3. Bulan ditulis dalam bahasa Indonesia (`JANUARI` … `DESEMBER`).
4. Ekstensi asli dipertahankan (huruf kecil).
5. Nama folder tidak boleh diawali `_` atau berupa nama cadangan Windows (`CON`, `NUL`, dst.).
6. Nama file maksimum 180 karakter; bagian nama perusahaan yang dipotong.

## Duplikat (dua kasus berbeda)

| Kasus | Deteksi | Perlakuan |
|---|---|---|
| Isi file sama persis | SHA-256 sama | Ditandai `duplicate` di preview; default dilewati, pengguna boleh tetap menyimpan. |
| Isi berbeda, nama hasil sama | Path sudah dipakai | Otomatis diberi akhiran `_02`, `_03`, … Tidak pernah menimpa. |

Kasus kedua akan sering terjadi, karena dalam satu bulan bisa ada beberapa file untuk kategori dan nomor kolektif yang sama.
