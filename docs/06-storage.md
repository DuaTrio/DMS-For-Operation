# 6. Storage Integration Design

## Antarmuka

```python
class StorageAdapter(Protocol):
    def put(self, local_path, remote_path) -> None: ...   # gagal jika sudah ada
    def open_read(self, remote_path): ...                 # stream
    def move(self, src, dst) -> None: ...                 # gagal jika dst ada
    def stat(self, remote_path): ...                      # None jika tidak ada
    def makedirs(self, remote_dir) -> None: ...
    def delete(self, remote_path) -> None: ...
    def capacity(self): ...                               # None jika tidak didukung
```

Implementasi: `SftpAdapter` (diutamakan), `FtpsAdapter`, `FtpAdapter` (dengan peringatan: password dan data tidak terenkripsi), `LocalAdapter` (pengembangan dan pengujian).

## Konfigurasi (menu Settings)

Protokol, host, port, username, password atau kunci SSH, root path, sidik jari host key, jumlah koneksi paralel. Tombol **Test Connection** menguji tulis, baca, rename, hapus, dan pembacaan kapasitas.

Mengganti koneksi **tidak** memindahkan file. Isi storage lama harus disalin dulu, lalu diverifikasi dengan job rekonsiliasi.

## Kapasitas storage: keterbatasan protokol

FTP/FTPS tidak punya perintah standar untuk total dan sisa kapasitas. SFTP bisa, hanya jika server mendukung ekstensi `statvfs@openssh.com`. Urutan yang dipakai:

1. `statvfs` lewat SFTP.
2. Jika server aplikasi juga bisa me-mount share (SMB/NFS): baca dari mount.
3. Jika tidak keduanya: administrator mengisi total kapasitas; terpakai = jumlah ukuran file menurut database. Dashboard menandainya **"estimasi"** (file di luar aplikasi tidak terhitung).

## Menjaga file dan metadata tetap sinkron

Database dan storage tidak bisa berada dalam satu transaksi, jadi tiap operasi memakai tahapan:

1. Tulis niat di database (`storing` / `moving`, path tujuan dipesan).
2. Jalankan operasi di storage.
3. Verifikasi.
4. Tandai selesai dan catat audit.

Saat worker mulai, dokumen yang tertinggal di status `storing`/`moving` diperiksa di storage lalu diselesaikan atau dikembalikan. Job rekonsiliasi berkala menandai dokumen `missing` dan melaporkan file tak dikenal, tanpa menghapus apa pun.

Penghapusan memindahkan file ke `_TRASH`. Hapus permanen hanya oleh administrator.

## Syarat operasional

- Akun FTP/SFTP khusus aplikasi; pengguna lain sebaiknya tidak menulis langsung ke root storage.
- Backup storage **dan** database berada di luar cakupan aplikasi dan perlu dijadwalkan.
