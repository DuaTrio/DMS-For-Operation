# 5. Bulk Upload Workflow

```mermaid
sequenceDiagram
  participant U as Pengguna
  participant A as API
  participant W as Worker
  participant S as Storage
  participant D as Database
  U->>A: 1. Buat batch, kirim daftar file
  U->>A: Unggah per file (4 paralel) atau ZIP
  A->>D: upload_items
  W->>W: 2. Validasi ekstensi, ukuran, integritas, SHA-256
  W->>S: Simpan ke _STAGING
  W->>D: 3. Klasifikasi otomatis
  A-->>U: 4. Upload Preview (tabel + edit massal)
  U->>A: 5. Konfirmasi
  A->>D: 6. Antrekan job per item
  loop tiap item
    W->>D: 7. Pesan path unik, status storing
    W->>S: Pindahkan _STAGING ke folder final
    W->>S: Verifikasi ukuran
    W->>D: status stored + audit
    W-->>U: progres (SSE)
  end
  A-->>U: 8. Laporan (unduh XLSX/CSV)
```

## Metode upload

| Metode | Implementasi |
|---|---|
| Multiple file | `<input type="file" multiple>` |
| Drag & drop | termasuk folder yang ditarik |
| Folder | `<input webkitdirectory>`, path relatif disimpan |
| ZIP | diekstrak di server dengan batas keamanan (dokumen 01) |

Tiap file diunggah terpisah, sehingga koneksi terputus hanya mengulang file yang belum sampai. Jika tab ditutup saat masih mengunggah, pengguna memilih ulang file dan yang sudah diterima dilewati. Setelah konfirmasi, proses berjalan di server walaupun browser ditutup.

## Status item

```mermaid
stateDiagram-v2
  [*] --> received
  received --> invalid
  received --> duplicate
  received --> pending_classification
  received --> ready
  pending_classification --> ready : metadata dilengkapi
  duplicate --> ready : tetap simpan
  duplicate --> skipped
  ready --> queued : konfirmasi
  queued --> processing
  processing --> success
  processing --> failed
  failed --> queued : retry
```

## Retry tanpa file ganda

- Setiap item punya ID tetap dan paling banyak satu `document_id` (unik di database).
- Path tujuan dipesan di database sebelum file dipindahkan.
- Saat retry, worker memeriksa dulu: jika file di tujuan sudah ada dan ukuran serta hash cocok, cukup tandai berhasil.
- Kegagalan satu item tidak menghentikan item lain. Gangguan jaringan diulang otomatis 3 kali dengan jeda bertambah.

## Laporan

Total diproses, berhasil, gagal, menunggu klasifikasi, duplikat, total ukuran tersimpan, dan rincian per file.

Item yang belum lengkap tidak ikut dikonfirmasi; tetap ada di batch dan bisa diselesaikan belakangan. Staging tidak dihapus otomatis tanpa pemberitahuan.
