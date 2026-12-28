"""Worker: memindahkan file dari staging ke folder final. Aman diulang (idempoten)."""

import logging
import uuid
from datetime import timedelta

from sqlalchemy import or_, select, update
from sqlalchemy.orm import Session, sessionmaker

from .config import Settings
from .models import (
    Category, CollectiveNumber, Document, DocumentCounter, DocumentEvent, UploadBatch, UploadItem, User, utcnow,
)
from .storage import StorageAdapter, UnsafePathError
from .uploads import active_category_ids, free_path

log = logging.getLogger("dms.worker")


class PermanentError(Exception):
    """Kesalahan yang tidak akan hilang dengan mengulang otomatis."""


def claim_next(sessions: sessionmaker, settings: Settings) -> str | None:
    with sessions() as db:
        now = utcnow()
        # Item yang ditinggal worker mati dikembalikan ke antrean.
        db.execute(update(UploadItem).where(
            UploadItem.status == "processing",
            UploadItem.locked_at < now - timedelta(minutes=settings.stale_lock_minutes),
        ).values(status="queued"))
        db.commit()
        while True:
            item_id = db.scalar(select(UploadItem.id).where(
                UploadItem.status == "queued",
                or_(UploadItem.run_after.is_(None), UploadItem.run_after <= now),
            ).order_by(UploadItem.created_at, UploadItem.seq).limit(1))
            if item_id is None:
                return None
            # UPDATE bersyarat: hanya satu worker yang berhasil mengambil item ini.
            claimed = db.execute(update(UploadItem).where(
                UploadItem.id == item_id, UploadItem.status == "queued",
            ).values(status="processing", locked_at=now, attempts=UploadItem.attempts + 1))
            db.commit()
            if claimed.rowcount == 1:
                return item_id


def _next_code(db: Session) -> str:
    year = utcnow().year
    bumped = db.execute(update(DocumentCounter).where(DocumentCounter.year == year)
                        .values(value=DocumentCounter.value + 1))
    if bumped.rowcount == 0:
        db.add(DocumentCounter(year=year, value=1))
        db.flush()
    value = db.scalar(select(DocumentCounter.value).where(DocumentCounter.year == year))
    return f"DOC-{year}-{value:06d}"


def _reserve(db: Session, storage: StorageAdapter, settings: Settings, item: UploadItem, owner: User) -> None:
    """Memesan path unik di database sebelum file disentuh."""
    category = db.get(Category, item.category_id)
    if category is None or category.id not in active_category_ids(db):
        raise PermanentError("Jenis dokumen tidak aktif")
    if not db.get(CollectiveNumber, item.collective_id).is_active:
        raise PermanentError("NOKOL nonaktif")
    folder, name = free_path(db, storage, settings, item)
    path = f"{folder}/{name}"
    document = Document(
        id=str(uuid.uuid4()), doc_code=_next_code(db), category_id=item.category_id,
        collective_id=item.collective_id, period_month=item.period_month, period_year=item.period_year,
        original_filename=item.original_filename, current_filename=name, storage_path=path,
        path_key=path.lower(), extension=item.extension, size_bytes=item.size_bytes, sha256=item.sha256,
        status="storing", uploaded_by=owner.id, label=item.label,
    )
    db.add(document)
    db.flush()
    item.document_id = document.id
    item.target_folder, item.proposed_filename, item.path_key = folder, name, path.lower()
    db.commit()


def _store(db: Session, storage: StorageAdapter, settings: Settings, item: UploadItem) -> None:
    owner = db.get(User, db.get(UploadBatch, item.batch_id).created_by)
    if item.document_id is None:
        _reserve(db, storage, settings, item, owner)
    document = db.get(Document, item.document_id)

    if document.status != "stored":
        if storage.exists(document.storage_path):
            if storage.sha256(document.storage_path) != document.sha256:
                # File asing menempati path: lepaskan pesanan, percobaan berikutnya memilih nama lain.
                item.document_id = None
                db.flush()
                db.delete(document)
                db.commit()
                raise OSError("File tujuan sudah ada dengan isi berbeda")
            # Sudah dipindahkan pada percobaan sebelumnya.
            storage.delete(item.staging_path)
        else:
            if not storage.exists(item.staging_path):
                raise PermanentError("File staging hilang; unggah ulang")
            storage.move(item.staging_path, document.storage_path)
            if storage.sha256(document.storage_path) != document.sha256:
                raise PermanentError("Hash file tersimpan tidak cocok")

        document.status = "stored"
        after = {"path": document.storage_path, "filename": document.current_filename}
        for action, actor, value in (
            ("uploaded", owner.id, {"original_filename": item.original_filename}),
            ("classified", None, {"category_id": document.category_id, "month": document.period_month,
                                  "year": document.period_year}),
            ("renamed", None, {"filename": document.current_filename}),
            ("stored", None, after),
        ):
            db.add(DocumentEvent(document_id=document.id, batch_id=item.batch_id, actor_id=actor,
                                 action=action, after_value=value))

    item.status, item.message, item.run_after, item.locked_at = "success", None, None, None


def process_item(sessions: sessionmaker, storage: StorageAdapter, settings: Settings, item_id: str) -> None:
    with sessions() as db:
        try:
            _store(db, storage, settings, db.get(UploadItem, item_id))
            db.commit()
            return
        except (PermanentError, UnsafePathError) as error:
            permanent, message = True, str(error)
        except Exception as error:  # satu item gagal tidak boleh menghentikan batch
            log.exception("Gagal memproses item %s", item_id)
            permanent, message = False, f"Gagal menyimpan ({type(error).__name__})"
        db.rollback()
        item = db.get(UploadItem, item_id)
        item.message, item.locked_at = message[:500], None
        if permanent or item.attempts >= settings.max_attempts:
            item.status = "failed"
        else:
            item.status = "queued"
            item.run_after = utcnow() + timedelta(seconds=settings.retry_backoff_seconds * 2 ** (item.attempts - 1))
        db.commit()


def run_pending(sessions: sessionmaker, storage: StorageAdapter, settings: Settings) -> int:
    processed = 0
    while item_id := claim_next(sessions, settings):
        process_item(sessions, storage, settings, item_id)
        processed += 1
    return processed


def run_forever(sessions: sessionmaker, storage: StorageAdapter, settings: Settings, stop) -> None:
    while not stop.is_set():
        try:
            run_pending(sessions, storage, settings)
        except Exception:
            log.exception("Worker error")
        stop.wait(1)
