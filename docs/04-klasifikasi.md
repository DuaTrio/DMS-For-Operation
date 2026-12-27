# 4. Document Classification Workflow

```mermaid
flowchart TD
  A[File masuk] --> B[Baca nama file]
  B --> C[Baca nama folder asal / path ZIP]
  C --> D{Lengkap?}
  D -- belum --> E[Baca isi: header XLSX/CSV, teks PDF, DOCX]
  D -- ya --> F[Cocokkan NOKOL dengan master data]
  E --> F
  F --> G{Kategori, bulan, tahun, NOKOL, perusahaan<br/>lengkap dan tidak bertentangan?}
  G -- ya --> H[Status: Ready]
  G -- tidak --> I[Status: Pending Classification]
  I --> J[Isi manual / bulk assignment]
  J --> G
  H --> K[Buat nama file dan folder tujuan]
```

## Sumber metadata, dari prioritas tertinggi

1. Input pengguna (tidak pernah ditimpa oleh deteksi otomatis).
2. Nama file.
3. Nama folder asal.
4. Isi dokumen.

Jika dua sumber otomatis bertentangan, item **tidak** ditebak; statusnya Pending Classification dengan keterangan konflik.

## Aturan deteksi

| Field | Cara |
|---|---|
| Kategori | Kata kunci per kategori (diatur administrator), misalnya `SETORAN`, `IURAN`. |
| Bulan | Nama/singkatan Indonesia dan Inggris, atau pola `MM-YYYY`, `YYYY-MM`, `YYYYMM`. |
| Tahun | Angka 2000–2099. |
| NOKOL | 1–15 digit sesuai Master NOKOL. Angka di bawah 6 digit yang tidak terdaftar diabaikan. |
| Perusahaan | Diambil dari master NOKOL; jika NOKOL tidak ada, dicocokkan dari nama perusahaan yang sudah terdaftar. |

**Master data NOKOL → perusahaan sangat menentukan.** Sebaiknya diimpor dari Excel di awal. NOKOL yang belum terdaftar membuat item berstatus Pending sampai administrator atau operator mendaftarkannya, sehingga salah ketik tidak menciptakan folder perusahaan baru.
