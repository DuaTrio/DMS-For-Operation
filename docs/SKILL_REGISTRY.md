# Skill Registry - DMS

Semua skill berada di `D:\Magang\DMS\.claude\skills\` (project-scoped). Tidak ada instalasi global.

## Skill eksternal (terpasang)

| Skill | Sumber | Lisensi | Tanggung jawab | Metode | Tumpang tindih |
|---|---|---|---|---|---|
| `unslop` | github.com/heydamir/unslop (`skills/unslop`) | CC-BY-4.0 | Audit & perbaikan UI yang terlihat seperti AI | Salin folder | Dengan `anti-ai-design-patterns` (tidak dipasang) |
| `web-accessibility-a11y` | github.com/plugin87/full-stack-design-skills | MIT | WCAG, keyboard, ARIA, kontras | Salin folder | Dengan `accessibility-testing` (sisi pengujian) |
| `design-tokens-system` | plugin87 | MIT | Token desain | Salin folder | - |
| `responsive-universal-design` | plugin87 | MIT | Layout responsif | Salin folder | - |
| `design-systems-architecture` | plugin87 | MIT | Struktur design system | Salin folder | - |
| `unit-testing` | github.com/petrkindlmann/qa-skills | MIT | Unit test | Salin folder | - |
| `api-testing` | petrkindlmann/qa-skills | MIT | Pengujian REST | Salin folder | - |
| `playwright-automation` | petrkindlmann/qa-skills | MIT | E2E browser | Salin folder | Dengan `accessibility-testing` (sebagian) |
| `security-testing` | petrkindlmann/qa-skills | MIT | OWASP, dependensi, auth | Salin folder | Dengan `dms-security-audit` (tinjauan vs pengujian) |
| `accessibility-testing` | petrkindlmann/qa-skills | MIT | Pengujian aksesibilitas | Salin folder | Dengan `web-accessibility-a11y` |

## Skill kustom DMS (dibuat di proyek)

| Skill | Tanggung jawab utama | Bergantung pada |
|---|---|---|
| `dms-project-mapper` | Peta arsitektur, dependensi, drift | `docs/01`–`03` |
| `dms-ui-ux` | Standar visual BNI-inspired, token, responsif | `prototype/`, skill `unslop` |
| `dms-document-engine` | Klasifikasi dan penamaan | `docs/03`, `docs/04` |
| `dms-storage-engineer` | SFTP/FTPS/FTP, path aman, kapasitas, pemulihan | `docs/06` |
| `dms-bulk-upload` | Upload massal, antrean, retry, laporan | `docs/05`, `dms-storage-engineer` |
| `dms-search-engine` | Pencarian metadata, indeks | `docs/02` |
| `dms-document-tracker` | Document ID, audit trail | `docs/02` |
| `dms-dashboard` | Definisi metrik dan kapasitas | `dms-storage-engineer` |
| `dms-security-audit` | Auth, RBAC, upload, path traversal, rahasia | `docs/01` |
| `dms-qa` | Matriks uji dan regresi | semua di atas |

## Dilewati (lihat `SKILL_INSTALLATION_REPORT.md`)
`react-architect`, `fastapi-architect` (ghalex), `owasp-security` (jojojobring), `architecture/*` dan `backend/database` (AdItYaSiNhG), dan skill workflow/git lainnya.

## Cara skill ditemukan
Claude Code memuat skill dari `.claude/skills/<nama>/SKILL.md`. Nama dan `description` di frontmatter dipakai untuk memutuskan kapan skill dipanggil; panggilan manual dengan `/<nama>`. Setelah menambah skill, mulai ulang sesi atau jalankan `/reload-plugins` (bila tersedia).

## Ketergantungan
- Unslop: opsional Playwright dan ffmpeg untuk snapshot/video. Belum dipasang; tidak wajib.
- Skill di atas tidak membutuhkan Node.js, karena disalin manual.
