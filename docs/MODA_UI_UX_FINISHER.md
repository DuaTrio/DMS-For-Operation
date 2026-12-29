# Penyempurnaan UI/UX MODA

Rancangan `prototype/moda-baru.html` diterapkan ke `frontend/src` dengan koreksi dari dokumen UI/UX Finisher.
Tidak ada perubahan skema database, endpoint, aturan role, atau dependensi.

## Ringkasan evaluasi

| Temuan | Perbaikan |
|---|---|
| Subjudul dan keterangan mengulang judul | Header hanya judul halaman; keterangan yang tidak menambah informasi dihapus |
| Riwayat Upload: tanggal dan jam terpisah, nama petugas, baris tidak seragam | Satu baris per dokumen, waktu satu kolom, NPP petugas |
| Tampilan tiap halaman berbeda, banyak gradien dan efek angkat | Satu set token dan komponen; bayangan hanya untuk elemen melayang |
| Menu dan filter terpotong di layar kecil | Popover menyesuaikan posisi; menu ringkas di tablet, laci di ponsel |
| Kategori memakai dialog bawaan browser | Dialog konfirmasi yang sama di semua halaman |

## Perubahan per halaman

- **Kerangka:** menu samping berikon yang bisa diciutkan, header 60px, menu akun berisi Keluar.
- **Upload Documents:** tiga tahap (Pilih file, Lengkapi nama, Simpan). Bagian nama yang kurang terlihat sebagai celah. NOKOL yang sama bisa dipakai untuk file lain yang NOKOL-nya kosong. Setelah selesai ada ringkasan dan Laporan CSV.
- **Riwayat Upload dan Dokumen:** tabel yang sama. Keduanya punya menu aksi.
- **Kalender:** perilaku tetap, tampilan disamakan. Pilihan cepat ada di tombol ikon.
- **Management Nokol:** daftar di kiri, tambah satu per satu atau impor CSV di kanan, tautan ke dokumen tiap NOKOL.
- **Kategori:** tabel dan formulir berdampingan; ubah memakai formulir yang sama.
- **Pengguna:** saringan role dan Nonaktif dalam satu baris tab, tabel akses tiap role.
- **Login:** dua panel, tombol tampilkan password, keadaan memuat dan gagal.

## Teks yang dihapus dan dipertahankan

| Teks | Keputusan | Alasan |
|---|---|---|
| Subjudul di bawah judul halaman | Dihapus | Mengulang judul atau menu |
| "Hari ini, 27 Desember 2026" | Menjadi "Hari ini" | Tanggal sudah ada di setiap baris |
| Kartu statistik pengguna | Dihapus | Jumlahnya sudah ada di tab saringan |
| Penjelasan role di formulir | Diganti daftar menu | Lebih tepat daripada kalimat umum |
| Aturan NPP dan password | Dipertahankan | Aturan validasi |
| Jenis file dan batas 50 MB | Dipertahankan | Batas file |
| Akibat hapus, batalkan, nonaktifkan | Dipertahankan | Tindakan berdampak |
| "Jangan menutup halaman ini" saat mengirim | Dipertahankan | Status proses |

## Struktur tabel Riwayat Upload

Aksi, Dokumen, Kategori, Periode Dokumen, NOKOL, Waktu Upload, NPP Petugas. Nama perusahaan ada di Keterangan.

Menu aksi: Keterangan, Ubah penamaan, Unduh, dan Hapus data (hanya di Riwayat Upload). Di Dokumen, Viewer tidak melihat Ubah penamaan, dan Operator hanya bisa memakainya untuk unggahannya sendiri, mengikuti aturan backend.
Keterangan membuka Detail Dokumen (`components/DetailDialog.tsx`); ikon dan nama file tidak bisa diklik.

- Tinggi baris 48px di semua ukuran. Teks panjang dipotong dengan elipsis, teks lengkapnya ada di tooltip.
- Waktu memakai jam komputer pengguna, contoh `27 Des 2026, 20.14`.
- Kelompok hari hanya tampil bila urutannya terbaru dulu.
- Operator tidak melihat kolom NPP karena riwayatnya hanya berisi unggahannya sendiri.
- Sampai 1180px, Kategori dan Perusahaan disembunyikan; sampai 860px, Periode juga. Ketiganya tetap ada di nama file. Di ponsel, waktu dan petugas pindah ke bawah nama file.

## Sumber NPP

NPP dibaca dari `users.username` milik pengunggah, lewat field baru `uploaded_by_npp` di `GET /api/documents`. Field lama `uploaded_by` tidak berubah.

- Akun terhapus: awalan `hapus-{id}-` dibuang sehingga NPP aslinya tetap tampil.
- Akun lama yang login-nya memakai huruf: field berisi `null`, tabel menampilkan nama, dan tooltip menyebut "NPP belum tersedia".
- Tabel bisa diurutkan menurut NPP (`sort=npp`).

## File

- Backend: `app/routers/documents.py`, `tests/test_documents.py`.
- Baru: `components/` Icon, NameFields, NameParts, PasswordField, Shell, UploadEditor, ui; `lib/` format, format.test, useFloating, useTier.
- Diubah: `App.tsx`, `styles.css`, `types.ts`, semua halaman di `pages/`, komponen ActionMenu, ConfirmDialog, NokolAutocomplete, PeriodFilter, RenameDialog, serta `lib/` Messages, Pager, pages, period.

## Hasil pengujian (27 Desember 2026)

| Pengujian | Hasil |
|---|---|
| Tes backend | 65 lulus, 2 di antaranya baru sejak catatan 63 tes; 1 untuk NPP |
| Tes frontend | 13 lulus |
| Pemeriksaan tipe dan build | Berhasil |
| Skenario browser (upload, riwayat, saringan, akun, role, keadaan gagal) | 64 pemeriksaan lulus, tanpa galat konsol |
| Lebar 1440, 1366, 1280, 1024, 768, 390 | Tidak ada halaman yang melebar ke samping |

Browser diuji di Edge dengan salinan database dan akun sementara. Data ujinya mencakup nama file dan perusahaan panjang, NPP 24 digit, akun tanpa NPP, akun terhapus, kategori panjang, dan hasil kosong.
Gambar sebelum ada di `tangkapan-layar/`, gambar sesudah di `tangkapan-layar/sesudah/` (tidak masuk git).

## Belum selesai atau tidak dikerjakan

- **Dashboard dan Tracker** belum ada; tidak dibuatkan data contoh.
- **Ubah dan hapus NOKOL** belum ada karena endpoint-nya belum tersedia.
- **Hak akses per kategori** tidak ditambahkan; semua role melihat semua kategori sesuai keputusan sebelumnya.
- **Nama menu** tetap "Management Nokol", bukan "Master NOKOL" seperti di dokumen acuan.
- Di 1366px dengan menu terbuka, nama file panjang terpotong; menciutkan menu memberi ruang tambahan.
- Belum diuji di Firefox, Safari, pembaca layar, dan perangkat sentuh sungguhan.
