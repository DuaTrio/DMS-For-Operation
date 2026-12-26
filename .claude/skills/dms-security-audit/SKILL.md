---
name: dms-security-audit
description: Audits DMS security - authentication (Argon2id, sessions, login throttling), RBAC for Administrator/Operator/Viewer, file upload validation, ZIP and path traversal prevention, credential handling for FTP/SFTP, and audit logging. Use when reviewing auth, upload, download, storage, or settings code, or before any release.
---

# DMS Security Audit

## Scope
Tinjauan keamanan untuk seluruh DMS. Sumber: bagian Security di `docs/01-arsitektur.md`. Skill ini meninjau dan melaporkan; perbaikan dikerjakan oleh modul terkait.

## Checklist review
**Autentikasi & sesi**
- Password di-hash dengan Argon2id. Tidak ada plaintext atau MD5/SHA sederhana.
- Cookie `HttpOnly`, `Secure`, `SameSite`. Login dibatasi percobaannya.
- Logout menghapus sesi di server.

**Otorisasi (RBAC)**
- Setiap endpoint memeriksa peran di backend, bukan hanya menyembunyikan tombol.
- Operator dibatasi kategori yang diizinkan (`user_category_access`). Viewer hanya membaca dan mengunduh.
- Hapus permanen dan pengelolaan pengguna hanya untuk Administrator.

**Upload & file**
- Daftar ekstensi, batas ukuran, pemeriksaan magic bytes.
- ZIP: tolak path `..` atau absolut, batasi jumlah entri, ukuran ekstrak total, dan rasio kompresi.
- Nama file dibersihkan (lihat `dms-document-engine`). Tidak ada path dari input pengguna yang dipakai langsung.

**Path traversal**
- Setiap path storage dinormalisasi lalu diperiksa berada di bawah root. Tolak `..`, `\`, dan byte null.

**Rahasia**
- Kredensial storage terenkripsi; kunci dari environment variable. Tidak pernah dikirim ke browser atau dicatat di log.
- `.env` dan kunci tidak masuk repository.

**Audit**
- Aksi penting tercatat di `document_events` atau log audit: login, gagal login, unduh, hapus, ubah peran, ubah konfigurasi storage.
- Akun aplikasi tidak bisa menghapus log audit.

## Execution guidelines
1. Mulai dari endpoint: daftar semua rute, lalu periksa tiap rute terhadap checklist.
2. Laporkan temuan dengan tingkat (kritis, tinggi, sedang, rendah), path file, dan langkah perbaikan.
3. Jangan menjalankan exploit terhadap sistem yang bukan milik Anda. Uji hanya di lingkungan lokal.
4. Dependensi diperiksa dengan `npm audit` atau `pip-audit` setelah stack terpasang.

## Quality standards
- Tidak ada temuan kritis yang terbuka saat rilis.
- Setiap perbaikan keamanan punya test yang gagal sebelum perbaikan.

## Validation checklist
- [ ] Argon2id dan cookie aman terkonfirmasi di kode.
- [ ] RBAC diperiksa di backend untuk setiap endpoint.
- [ ] Uji path traversal dan ZIP slip lulus.
- [ ] Tidak ada kredensial di kode, log, atau respons.

## References
`docs/01-arsitektur.md`, `docs/06-storage.md`, skill `owasp-security` (bila dipasang), `security-testing`.
