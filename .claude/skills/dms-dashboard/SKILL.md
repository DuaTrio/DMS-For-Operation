---
name: dms-dashboard
description: Defines how DMS dashboard metrics are calculated - document totals by type, year, and company; storage used, free, and percent; upload counts; recent activity - and keeps them accurate and refreshed. Use when building or changing dashboard cards, charts, storage monitoring, or the statistics behind them.
---

# DMS Dashboard

## Scope
Halaman utama: ringkasan dokumen, monitoring storage, distribusi, dan aktivitas terbaru. Sumber angka: database dan `dms-storage-engineer` untuk kapasitas.

## Metric definitions
| Metrik | Rumus | Sumber |
|---|---|---|
| Total dokumen | jumlah `documents` dengan status `stored` | `documents` |
| Per jenis / tahun / perusahaan | `GROUP BY` pada `category_id`, `period_year`, perusahaan via `collective_id` | `documents` |
| Perusahaan terdaftar | jumlah `companies` aktif | `companies` |
| Nomor kolektif | jumlah `collective_numbers` | `collective_numbers` |
| Baru diunggah | dokumen dengan `uploaded_at` dalam 7 hari terakhir | `documents` |
| Storage terpakai | dari `capacity()`; bila tidak tersedia, jumlah `size_bytes` dan diberi label "estimasi" | storage / `documents` |
| Storage tersedia | total − terpakai | storage |

Dokumen `trashed` tidak dihitung di angka total, tetapi tetap dihitung di storage terpakai hingga dihapus permanen.

## Responsibilities
- Menyediakan angka yang bisa diverifikasi ulang dengan query SQL sederhana.
- Menentukan kesegaran data: angka dihitung ulang tiap 60 detik atau lewat SSE saat ada perubahan.
- Mengkonfirmasi bahwa grafik distribusi memakai satu sumbu (tidak ada sumbu ganda).

## Execution guidelines
1. Cache hasil agregasi selama 30–60 detik; jangan hitung ulang seluruh tabel setiap request.
2. Kapasitas diambil dari job terjadwal, bukan dari setiap request halaman.
3. Warna grafik mengikuti `dms-ui-ux`. Setiap grafik punya tabel alternatif atau label angka.

## Quality standards
- Angka dashboard sama dengan hasil query langsung pada data uji.
- Dashboard tetap responsif dengan 100.000 dokumen.

## Validation checklist
- [ ] Setiap kartu punya definisi di tabel di atas.
- [ ] Label "estimasi" muncul bila kapasitas tidak bisa dibaca.
- [ ] Angka cocok dengan query uji.

## References
`prototype/index.html` (dashboard), `docs/02-database.md`, `docs/06-storage.md`.
