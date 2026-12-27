# Panduan Pemasangan di Komputer Server Kantor (Uji Coba)

Panduan ini ditujukan untuk **agen Claude di komputer server** dan orang yang mendampinginya ("pengguna"). Agen menjalankan langkah satu per satu, pengguna menyetujui setiap perubahan.

**Sifat pemasangan ini: uji coba, bukan produksi.** Aplikasi memakai HTTP (password lewat jaringan tanpa enkripsi) dan server pengembangan. Pakai **data karangan saja**, jangan dokumen asli.

Hasil akhir: komputer lain di jaringan kantor membuka `http://<IP-SERVER>:5173` dan bisa login.

---

## Aturan untuk agen

1. **Tanya sebelum setiap perubahan.** Perubahan berarti: memasang software, membuat folder atau file, mengunduh paket, membuat akun, membuka port, mengubah pengaturan Windows, atau menjalankan server. Pakai format ini, lalu tunggu jawaban:

   > **Akan dijalankan:** (perintahnya)
   > **Gunanya:** ...
   > **Dampak ke komputer ini:** ...
   > **Risiko:** ...
   > **Cara membatalkan:** ...
   > Apakah aman dilanjutkan? (ya / tidak)

   Satu persetujuan hanya berlaku untuk perubahan yang disebutkan. Jawaban selain "ya" yang jelas berarti belum boleh.
2. Perintah yang **hanya membaca** (cek versi, IP, port, firewall) boleh langsung dijalankan.
3. **Jangan minta, membaca, atau mengetik password.** Pengguna mengetiknya sendiri. Jangan membuka `simulasi\AKUN_UJI.txt`.
4. Kalau ada error, atau kondisi komputer berbeda dari panduan ini, **berhenti dan jelaskan**. Jangan mencari jalan pintas seperti mematikan firewall atau antivirus, mengubah execution policy PowerShell, mengganti profil jaringan, atau menghentikan program lain.
5. Jangan menghapus atau menimpa file yang sudah ada. Jangan mengubah kode aplikasi, commit, atau push.
6. Jangan menyambungkan aplikasi ke file sharing kantor. Jangan mengatur `DMS_STORAGE_ROOT` ke folder bersama.
7. Laporkan hasil apa adanya, termasuk langkah yang gagal atau dilewati.

Panduan ini untuk **Windows dengan PowerShell**. Kalau server memakai sistem lain, berhenti dan beri tahu pengguna.

---

## Langkah 0. Periksa komputer (hanya membaca)

```powershell
[System.Environment]::OSVersion.VersionString
py -3.12 --version
node --version
git --version
Get-NetIPAddress -AddressFamily IPv4 | Format-Table InterfaceAlias, IPAddress, PrefixLength
Get-NetConnectionProfile | Format-Table InterfaceAlias, Name, NetworkCategory
Get-NetTCPConnection -State Listen -LocalPort 5173,8000 -ErrorAction SilentlyContinue
```

Lalu sampaikan ke pengguna dan pastikan:

- [ ] Komputer ini memang yang ditunjuk sebagai server, dan **IT kantor tahu** akan ada port yang dibuka.
- [ ] IP komputer ini. Perkiraan awal `172.17.18.146`; kalau berbeda, pakai IP yang sebenarnya di semua langkah dan beri tahu pengguna.
- [ ] Port 5173 dan 8000 belum dipakai program lain. Kalau dipakai, berhenti.
- [ ] Profil jaringan `Private` atau `DomainAuthenticated`. Kalau `Public`, berhenti dan minta pengguna bertanya ke IT.

## Langkah 1. Pasang software yang belum ada

Yang dibutuhkan:

| Software | Syarat | Perintah pasang |
|---|---|---|
| Python | 3.12 | `winget install -e --id Python.Python.3.12` |
| Node.js | 22.12 atau lebih baru | `winget install -e --id OpenJS.NodeJS.LTS` |
| Git | mendukung repository SHA-256 (diuji 2.52) | `winget install -e --id Git.Git` |

Lewati yang sudah memenuhi syarat. Kalau sudah terpasang versi lebih lama, **jangan langsung diperbarui**: tanyakan dulu apakah ada aplikasi lain di komputer ini yang memakainya.

Setelah memasang, buka PowerShell baru dan cek lagi versinya.

## Langkah 2. Ambil kode

Tanyakan folder tujuan ke pengguna (saran: `C:\DMS`). Jangan memakai folder bersama, OneDrive, atau drive jaringan.

```powershell
New-Item -ItemType Directory C:\DMS
cd C:\DMS
git clone https://github.com/DuaTrio/DMS-For-Operation.git
cd DMS-For-Operation
```

Kalau Git meminta login, pengguna yang mengisinya. Kalau aksesnya ditolak, minta pemilik repository memberi akses.

## Langkah 3. Pasang dependensi

```powershell
cd C:\DMS\DMS-For-Operation\backend
py -3.12 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
cd ..\frontend
npm.cmd ci
```

`npm.cmd` dipakai supaya tidak terhalang execution policy PowerShell.

## Langkah 4. Jalankan tes

```powershell
cd C:\DMS\DMS-For-Operation\backend
.\.venv\Scripts\python -m pytest -q
cd ..\frontend
npm.cmd test
```

Semua harus lulus. Kalau ada yang gagal, berhenti dan laporkan.

## Langkah 5. Buat akun administrator (diketik pengguna sendiri)

Agen **tidak** menjalankan perintah ini. Minta pengguna membuka PowerShell sendiri dan menjalankan:

```powershell
cd C:\DMS\DMS-For-Operation\backend
.\.venv\Scripts\python -m app.cli create-admin --username admin
```

Password diminta dua kali, minimal 8 karakter dengan huruf kapital, huruf kecil, angka, dan simbol. Ketikannya tidak terlihat di layar, itu normal. Pakai password yang **tidak dipakai di akun lain**.

## Langkah 6. Isi data contoh (opsional, tanyakan dulu)

Menambah kategori, perusahaan, NOKOL karangan, serta akun `uji_operator` dan `uji_viewer`.

```powershell
cd C:\DMS\DMS-For-Operation\backend
.\.venv\Scripts\python ..\simulasi\isi_data_contoh.py
cd ..
.\backend\.venv\Scripts\python simulasi\buat_file_uji.py
```

Password akun uji tersimpan di `simulasi\AKUN_UJI.txt`. Pengguna membukanya sendiri.

## Langkah 7. Nyalakan aplikasi

Dua jendela PowerShell terpisah, keduanya tetap terbuka. Jangan pakai `start-dev.cmd` di server: frontend yang dinyalakannya tidak bisa diakses dari komputer lain.

Jendela 1, backend:

```powershell
cd C:\DMS\DMS-For-Operation\backend
$env:DMS_COOKIE_SECURE="false"
.\.venv\Scripts\python -m uvicorn --factory app.main:create_app --port 8000
```

`DMS_COOKIE_SECURE=false` diperlukan karena masih HTTP. Jangan menambahkan `--host` pada backend; port 8000 cukup diakses dari komputer ini.

Jendela 2, frontend:

```powershell
cd C:\DMS\DMS-For-Operation\frontend
npm.cmd run dev -- --host
```

Kalau muncul **dialog Windows Firewall** untuk Node.js, agen berhenti dan pengguna memutuskan: centang **Private/Domain saja**, jangan Public. Dialog yang ditutup atau dibatalkan bisa membuat aturan blokir.

Cek dari komputer server:

```powershell
Invoke-RestMethod http://localhost:5173/api/health
```

Hasilnya harus `status : ok`.

## Langkah 8. Buka port di firewall

Ini langkah paling berisiko. Sampaikan ke pengguna:

- **Dampak:** komputer lain di subnet yang sama bisa membuka aplikasi.
- **Risiko:** koneksi tidak terenkripsi, sehingga orang di jaringan itu berpotensi menyadap password. Server pengembangan juga memperlihatkan kode sumber frontend.
- **Pembatasan:** hanya port 5173, hanya subnet lokal, tidak berlaku di jaringan Public.
- **Membatalkan:** `Remove-NetFirewallRule -DisplayName "DMS uji coba 5173"`

Setelah disetujui, jalankan di PowerShell **Run as administrator**:

```powershell
New-NetFirewallRule -DisplayName "DMS uji coba 5173" -Direction Inbound -Protocol TCP -LocalPort 5173 -RemoteAddress LocalSubnet -Profile Domain,Private -Action Allow
```

Kalau komputer pegawai berada di subnet lain, koneksinya akan tetap tertolak. Jangan diperlebar sendiri; tanyakan rentang IP yang benar ke IT.

## Langkah 9. Coba dari komputer lain

Di komputer pegawai, buka `http://<IP-SERVER>:5173` dan login.

Kalau tidak bisa dibuka, periksa berurutan (hanya membaca):

1. Kedua jendela server masih berjalan.
2. Di komputer pegawai: `Test-NetConnection <IP-SERVER> -Port 5173`
3. Di server, adakah aturan blokir untuk Node.js: `Get-NetFirewallRule -Direction Inbound -Action Block -Enabled True`
4. Kedua komputer berada di jaringan atau VPN yang sama.

Laporkan temuannya dan minta persetujuan sebelum memperbaiki apa pun.

## Langkah 10. Cegah komputer tidur (opsional, tanyakan dulu)

Catat dulu nilai sekarang agar bisa dikembalikan:

```powershell
powercfg /query SCHEME_CURRENT SUB_SLEEP STANDBYIDLE
```

Lalu, kalau disetujui:

```powershell
powercfg /change standby-timeout-ac 0
```

Membatalkan: `powercfg /change standby-timeout-ac <menit semula>` (nilai pada `powercfg /query` dalam detik heksadesimal).

---

## Setelah terpasang

**Akun pegawai.** Login sebagai `admin`, buat akun di menu **Pengguna**. Satu orang satu akun.

| Peran | Bisa |
|---|---|
| Administrator | Mengatur kategori, NOKOL, pengguna, dan upload |
| Operator | Upload pada kategori yang diizinkan |
| Viewer | Halaman untuk melihat dokumen belum dibuat |

**Data awal.** Kalau Langkah 6 dilewati, isi **Kategori** dan **Master NOKOL** dulu. Tanpanya semua file berstatus "Perlu klasifikasi".

**Mematikan dan menyalakan.** Tekan `Ctrl+C` di kedua jendela. Untuk menyalakan lagi, ulangi Langkah 7 saja. Akun dan data tetap ada. Aplikasi tidak menyala sendiri setelah komputer restart.

**Backup.** Matikan kedua server, lalu salin `backend\dms_dev.db*` dan folder `backend\storage_dev` ke tempat lain.

**Yang belum ada di aplikasi:** Dashboard, pencarian dan unduh dokumen, Tracker, sambungan SFTP/FTPS.

## Membatalkan pemasangan

Tanyakan persetujuan untuk tiap butir.

1. `Ctrl+C` di kedua jendela.
2. `Remove-NetFirewallRule -DisplayName "DMS uji coba 5173"`, serta aturan Node.js dari dialog Windows bila tadi dibuat.
3. Kembalikan pengaturan sleep.
4. Folder `C:\DMS\DMS-For-Operation` berisi database dan file yang sudah diupload. **Menghapusnya tidak bisa dibatalkan**; backup dulu bila masih diperlukan.
5. Python, Node.js, dan Git hanya dicopot kalau memang baru dipasang untuk ini.

## Sebelum dipakai dengan data asli

Butuh pekerjaan tambahan: HTTPS, frontend hasil build, layanan yang menyala otomatis, PostgreSQL yang sudah diuji, backup terjadwal, dan persetujuan IT.
