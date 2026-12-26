from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Konfigurasi aplikasi. Semua nilai bisa diganti dengan variabel environment berawalan DMS_."""

    model_config = SettingsConfigDict(env_prefix="DMS_", env_file=".env", extra="ignore")

    # Pengembangan: SQLite lokal. Produksi: postgresql+psycopg://user:pass@host/dms
    database_url: str = "sqlite:///./dms_dev.db"

    session_ttl_hours: int = 8
    max_failed_logins: int = 5
    lockout_minutes: int = 15
    # True di produksi (HTTPS). Matikan hanya untuk pengembangan HTTP lokal.
    cookie_secure: bool = True

    # Aturan master data. Panjang NOKOL masih menunggu konfirmasi (lihat docs/04-klasifikasi.md).
    nokol_min_len: int = 6
    nokol_max_len: int = 15

    max_import_bytes: int = 5 * 1024 * 1024

    # Storage (LocalAdapter). SFTP/FTPS menyusul di tahap 4.
    storage_root: str = "./storage_dev"
    folder_template: str = "{KATEGORI}/{TAHUN}/{PERUSAHAAN}"
    filename_template: str = "DATA_{KATEGORI}_{BULAN}_{TAHUN}_{NOKOL}_{PERUSAHAAN}"

    # Upload
    allowed_extensions: tuple[str, ...] = ("xlsx", "xls", "csv", "pdf", "docx")
    max_file_bytes: int = 50 * 1024 * 1024
    max_batch_items: int = 5000
    max_zip_bytes: int = 500 * 1024 * 1024
    max_zip_entries: int = 2000
    max_zip_total_bytes: int = 1024 * 1024 * 1024
    max_zip_ratio: int = 100

    # Worker. Matikan embedded_worker bila worker dijalankan terpisah (app.cli worker).
    embedded_worker: bool = True
    max_attempts: int = 3
    retry_backoff_seconds: int = 2
    stale_lock_minutes: int = 10
