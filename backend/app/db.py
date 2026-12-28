from sqlalchemy import Engine, create_engine, event, inspect, text
from sqlalchemy.pool import StaticPool


def make_engine(url: str) -> Engine:
    if not url.startswith("sqlite"):
        return create_engine(url, pool_pre_ping=True)

    memory = url in ("sqlite://", "sqlite:///:memory:")
    kwargs: dict = {"connect_args": {"check_same_thread": False, "timeout": 30}}
    if memory:
        # Database memori untuk pengujian: satu koneksi dipakai bersama.
        kwargs["poolclass"] = StaticPool
    engine = create_engine(url, **kwargs)

    @event.listens_for(engine, "connect")
    def _pragmas(connection, _record):
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        if not memory:
            cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()

    return engine


def add_missing_columns(engine: Engine) -> None:
    """create_all tidak menambah kolom pada tabel lama; kolom baru ditambahkan di sini."""
    added = (("upload_items", "label", "VARCHAR(60)"), ("users", "deleted_at", "TIMESTAMP"), ("documents", "label", "VARCHAR(60)"),
             ("collective_numbers", "is_active", "BOOLEAN NOT NULL DEFAULT TRUE"))
    for table, column, kind in added:
        if column not in {c["name"] for c in inspect(engine).get_columns(table)}:
            with engine.begin() as connection:
                connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {kind}"))
                if table == "documents":
                    # Keterangan dokumen lama diambil dari item upload-nya.
                    connection.execute(text(
                        "UPDATE documents SET label = (SELECT label FROM upload_items WHERE upload_items.document_id = documents.id)"))
