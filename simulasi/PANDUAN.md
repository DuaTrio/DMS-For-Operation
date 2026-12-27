# Panduan simulasi DMS

Semua data di folder ini karangan. Jangan mengunggah dokumen perusahaan yang asli selama uji.

## Persiapan
1. Jalankan `D:\Magang\DMS\start-dev.cmd`, lalu buka http://localhost:5173.
2. Masuk sebagai `admin` (password yang Anda buat sendiri). Akun Operator dan Viewer ada di `AKUN_UJI.txt`.
3. Data contoh sudah diisi:

| NOKOL | Perusahaan |
|---|---|
| 100200301 | PT SINAR ABADI |
| 100200302 | PT MAJU BERSAMA |
| 100200303 | PT CAHAYA NUSANTARA |
| 100200304 | KOPERASI KARYA SEJAHTERA |

Kategori: BUREKOL, MAINTENANCE, SETORAN, SPLIT.

## Skenario
Jalankan berurutan. Sebelum tiap skenario, klik **Mulai batch baru** (di bawah tabel) agar hasilnya terpisah.
Hasil yang diharapkan di bawah sudah diperoleh dari simulasi lewat API pada salinan database.

| # | Yang dilakukan | Hasil yang diharapkan |
|---|---|---|
| 1 | **Pilih file**: semua isi `01_normal`, lalu **Konfirmasi** | 5 Siap, lalu 5 Tersimpan. Contoh: `setoran mei 2026 PT Sinar Abadi.csv` mendapat NOKOL dari nama perusahaan |
| 2 | **Pilih file**: isi `02_perlu_klasifikasi` | 5 Perlu klasifikasi, masing-masing dengan alasan. Centang, isi Jenis, Bulan, Tahun, NOKOL, klik **Terapkan**, lalu konfirmasi |
| 3 | **Pilih file**: isi `03_duplikat_dan_nama_bentrok` | 3 Siap, 1 Duplikat. Dua file SPLIT mendapat nama sama, yang kedua berakhiran `_02`. Coba **Tetap simpan duplikat** |
| 4 | **Pilih file**: isi `04_tidak_valid` | 4 Tidak valid: ekstensi ditolak, file kosong, Excel palsu, PDF palsu |
| 5 | **Pilih folder**: `05_unggah_folder` | 3 Siap. Jenis, bulan, tahun, dan NOKOL dibaca dari nama folder |
| 6 | **Pilih file**: `06_zip\paket_setoran_2025.zip` | 6 Siap, 1 Perlu klasifikasi |
| 7 | **Pilih folder** atau tarik `07_massal_200_file` ke area unggah | 200 Siap. Uji progress, halaman tabel, **Pilih semua**, konfirmasi, **Unduh laporan CSV** |
| 8 | Menu **Master NOKOL** → impor `08_impor_nokol\nokol_tambahan.csv`, lalu unggah dua file CSV lain di folder itu | 2 NOKOL baru, 1 sudah ada, 1 baris salah (baris 5). Kedua file lalu berstatus Siap |
| 9 | Ulangi skenario 1 | 5 Duplikat, dengan keterangan kode dokumen yang sudah ada |
| 10 | **Batalkan batch**: pilih file apa saja, jangan konfirmasi, lalu batalkan | Batch berstatus dibatalkan, tidak ada file baru di storage |
| 11 | Keluar, masuk sebagai `uji_operator` | Tidak ada menu Pengguna. Kategori hanya SETORAN dan BUREKOL. File SPLIT berstatus Perlu klasifikasi ("tidak diizinkan") |
| 12 | Masuk sebagai `uji_viewer` | Tidak ada menu Upload; hanya melihat NOKOL dan kategori SETORAN |
| 13 | Masukkan password salah 5 kali pada `uji_viewer` | Akun terkunci 15 menit |

Untuk skenario 11, unggah file dengan isi baru (lihat "Mengulang dari awal"), supaya tidak tertangkap sebagai duplikat.

Skenario 10 sampai 13 belum termasuk dalam simulasi otomatis di atas.

## Melihat hasil
File tersimpan di `D:\Magang\DMS\backend\storage_dev\{KATEGORI}` (atau folder di `DMS_STORAGE_ROOT`).

## Mengulang dari awal
Membuat file uji baru dengan isi berbeda (angka putaran bebas):

```powershell
python D:\Magang\DMS\simulasi\buat_file_uji.py 2
```

Mengosongkan seluruh hasil uji: tutup jendela backend, lalu kembalikan database dari cadangan
`backend\dms_dev.sebelum-simulasi.db` dan hapus `backend\storage_dev`. Cadangan itu dibuat sebelum data contoh
diisi, jadi setelahnya jalankan lagi dari folder `backend`:

```powershell
.\.venv\Scripts\python ..\simulasi\isi_data_contoh.py
```

## Belum ada di aplikasi
Dashboard, Document Management (pencarian dokumen), Tracker, dan koneksi SFTP/FTPS.
