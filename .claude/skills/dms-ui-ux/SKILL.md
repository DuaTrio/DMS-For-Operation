---
name: dms-ui-ux
description: Enforces the DMS enterprise UI standard - BNI-inspired identity (dark teal, orange accent, white, light grey), consistent tokens, responsive layout, accessible components, and no generic AI-style UI. Use when building or reviewing any DMS screen, component, table, dashboard chart, or upload flow.
---

# DMS UI/UX

## Scope
Standar visual dan interaksi untuk seluruh antarmuka DMS: Dashboard, Document Management, Tracker, Upload Documents, Settings. Referensi visual: `prototype/index.html` dan identitas SIMPONI DPLK BNI.

## Design tokens (dari prototype, dikunci)
| Token | Nilai | Pakai untuk |
|---|---|---|
| `--teal` | `#0f4c58` | sidebar, judul, aksen utama |
| `--teal2` | `#17707f` | progress bar, data series utama |
| `--orange` | `#f26b21` | tombol utama, status aktif, aksen |
| `--bg` | `#f3f5f6` | latar halaman |
| `--line` | `#dde3e5` | garis tabel dan border |
| `--ink` / `--mute` | `#16262b` / `#5d6f75` | teks utama / sekunder |

Status (`ok`, `wait`, `bad`) memakai ikon + label, tidak hanya warna. Warna chart mengikuti palet tervalidasi di skill `dataviz` jika tersedia; jangan membuat warna baru di tiap komponen.

## Responsibilities
- Tipografi, spasi, dan hierarki konsisten; satu skala spasi.
- Tabel: paginasi server-side (10–50 baris), kolom sortable, sticky header, dan tidak pernah memuat seluruh dokumen sekaligus.
- Upload Preview: status per baris, edit massal via multi-select, dan tombol konfirmasi tidak aktif sebelum ada file siap.
- Responsif untuk desktop, laptop, dan tablet. Sidebar berubah menjadi navigasi horizontal di layar sempit.
- Hindari pola AI: gradien ungu, glow, emoji sebagai label, teks uppercase berlebihan, dan badge "New ✨". Gunakan skill `unslop` untuk audit layar yang sudah ada.

## Execution guidelines
1. Ambil token dari satu file (misalnya `styles/tokens.css`). Jangan hardcode warna di komponen.
2. Setiap aksi yang mengubah data punya label jelas dan konfirmasi jika destruktif (Hapus, Batalkan batch).
3. Pesan error menjelaskan penyebab dan langkah berikutnya, bukan hanya "Terjadi kesalahan".
4. Periksa kontras dan fokus keyboard dengan skill `web-accessibility-a11y`.

## Quality standards
- Kontras teks minimal WCAG AA. Target klik minimal 36px.
- Semua kontrol bisa diakses keyboard. Tidak ada overflow horizontal di 1366px dan 768px.
- Bahasa UI Indonesia; istilah teknis tetap konsisten (Document ID, NOKOL).

## Validation checklist
- [ ] Warna dan spasi berasal dari token.
- [ ] Tabel memakai paginasi dan tidak overflow horizontal di 1366px.
- [ ] Status memiliki ikon dan label.
- [ ] Layar diuji di 1366px dan 768px, tanpa error konsol.

## References
`prototype/index.html`, skill `unslop`, `web-accessibility-a11y`, `responsive-universal-design`, `design-tokens-system`.
