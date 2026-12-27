"""Penerimaan file ke staging dan penentuan status item (docs/05-bulk-upload.md)."""

import hashlib
import tempfile
import uuid
from datetime import date
from pathlib import Path, PurePosixPath
from typing import BinaryIO

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import naming
from .classification import classify
from .config import Settings
from .models import (
    Category, CollectiveNumber, Company, Document, UploadBatch, UploadItem, User, UserCategoryAccess,
)
from .storage import StorageAdapter
from .validation import integrity_problem

# Item yang metadatanya masih boleh diubah.
EDITABLE = ("pending_classification", "ready", "duplicate", "failed")


def allowed_category_ids(db: Session, user: User) -> set[int]:
    query = select(Category.id).where(Category.is_active.is_(True))
    if user.role != "admin":
        query = query.where(Category.id.in_(
            select(UserCategoryAccess.category_id).where(UserCategoryAccess.user_id == user.id)))
    return set(db.scalars(query))


def _copy_limited(source: BinaryIO, target: BinaryIO, limit: int) -> tuple[int, str] | None:
    digest, size = hashlib.sha256(), 0
    while chunk := source.read(1024 * 1024):
        size += len(chunk)
        if size > limit:
            return None
        digest.update(chunk)
        target.write(chunk)
    return size, digest.hexdigest()


def receive(
    db: Session, storage: StorageAdapter, settings: Settings, batch: UploadBatch, user: User,
    source: BinaryIO, relative_path: str, client_ref: str | None = None, problem: str | None = None,
) -> UploadItem:
    """Menyimpan satu file ke staging lalu mengklasifikasikannya. Aman diulang bila client_ref sama."""
    if client_ref:
        existing = db.scalar(select(UploadItem).where(
            UploadItem.batch_id == batch.id, UploadItem.client_ref == client_ref))
        if existing:
            return existing

    relative_path = relative_path.replace("\\", "/")[-500:]
    filename = PurePosixPath(relative_path).name[-255:] or "tanpa-nama"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

    item = UploadItem(
        id=uuid.uuid4().hex, batch_id=batch.id, client_ref=client_ref,
        original_filename=filename, relative_path=relative_path, extension=ext[:10], status="invalid",
    )

    if not problem and ext not in settings.allowed_extensions:
        problem = "Ekstensi tidak diizinkan"
    if not problem:
        with tempfile.TemporaryDirectory() as tmp:
            local = Path(tmp) / "incoming"
            with open(local, "wb") as handle:
                copied = _copy_limited(source, handle, settings.max_file_bytes)
            if copied is None:
                problem = "Ukuran file melebihi batas"
            else:
                item.size_bytes, item.sha256 = copied
                problem = integrity_problem(local, ext)
                if not problem:
                    item.staging_path = f"_STAGING/{batch.id}/{item.id}"
                    storage.put(local, item.staging_path)

    if problem:
        item.message = problem
    else:
        item.status = "pending_classification"
        rows = db.execute(select(CollectiveNumber.nokol, Company.name, CollectiveNumber.id)
                          .join(Company, Company.id == CollectiveNumber.company_id)).all()
        categories = [(c.id, [c.code, *(c.keywords or [])])
                      for c in db.scalars(select(Category).where(Category.is_active.is_(True)))]
        found = classify(filename, relative_path, categories, {n: name for n, name, _ in rows},
                         settings.nokol_min_len, settings.nokol_max_len)
        item.category_id = found.category_id
        # Periode yang tidak tertulis di nama file memakai bulan dan tahun berjalan.
        # Yang bertentangan tetap dikosongkan supaya dipilih pengguna.
        today = date.today()
        item.period_month = found.month or (today.month if "Bulan tidak terdeteksi" in found.reasons else None)
        item.period_year = found.year or (today.year if "Tahun tidak terdeteksi" in found.reasons else None)
        found.reasons = [r for r in found.reasons if r not in ("Bulan tidak terdeteksi", "Tahun tidak terdeteksi")]
        item.collective_id = next((cid for n, _, cid in rows if n == found.nokol), None)
        item.message = "; ".join(found.reasons)[:500] or None

    # Nomor urut diambil setelah file selesai diproses agar kunci database hanya sebentar.
    db.execute(update(UploadBatch).where(UploadBatch.id == batch.id)
               .values(item_count=UploadBatch.item_count + 1))
    item.seq = db.scalar(select(UploadBatch.item_count).where(UploadBatch.id == batch.id))
    db.add(item)
    try:
        db.commit()  # commit dulu agar unggahan paralel saling terlihat saat cek duplikat
    except IntegrityError:
        # Permintaan kembar dengan client_ref sama: pakai item yang sudah tercatat.
        db.rollback()
        if item.staging_path:
            storage.delete(item.staging_path)
        existing = db.scalar(select(UploadItem).where(
            UploadItem.batch_id == item.batch_id, UploadItem.client_ref == client_ref))
        if existing is None:
            raise
        return existing
    evaluate(db, storage, settings, item, user)
    db.commit()
    return item


def evaluate(db: Session, storage: StorageAdapter, settings: Settings, item: UploadItem, user: User) -> None:
    """Menentukan status, nama usulan, dan folder tujuan. 'user' adalah pemilik batch."""
    if item.status not in ("pending_classification", "ready", "duplicate"):
        return
    item.proposed_filename = item.target_folder = item.path_key = None

    if not item.keep_duplicate:
        stored = db.scalar(select(Document).where(Document.sha256 == item.sha256, Document.status == "stored"))
        earlier = db.scalar(select(UploadItem.id).where(
            UploadItem.batch_id == item.batch_id, UploadItem.sha256 == item.sha256,
            UploadItem.seq < item.seq, UploadItem.status.not_in(("invalid", "skipped"))).limit(1))
        if stored or earlier:
            item.status = "duplicate"
            # Kode dokumen hanya disebut bila pengguna memang berhak melihat kategorinya.
            if stored and (user.role == "admin" or stored.category_id in allowed_category_ids(db, user)):
                item.message = f"Isi sama dengan {stored.doc_code}"
            elif stored:
                item.message = "Isi sama dengan dokumen yang sudah tersimpan"
            else:
                item.message = "Isi sama dengan file lain di batch ini"
            return

    labels = (("category_id", "Jenis dokumen"), ("period_month", "Bulan"),
              ("period_year", "Tahun"), ("collective_id", "NOKOL"))
    missing = [label for attr, label in labels if getattr(item, attr) is None]
    if missing:
        item.status = "pending_classification"
        if item.message is None or item.message.startswith("Isi sama"):
            item.message = "Belum lengkap: " + ", ".join(missing)
        return
    if item.category_id not in allowed_category_ids(db, user):
        item.status = "pending_classification"
        item.message = "Jenis dokumen tidak aktif atau tidak diizinkan untuk Anda"
        return

    folder, name = free_path(db, storage, settings, item)
    item.status, item.message = "ready", None
    item.target_folder, item.proposed_filename = folder, name
    item.path_key = f"{folder}/{name}".lower()


def free_path(db: Session, storage: StorageAdapter, settings: Settings, item: UploadItem) -> tuple[str, str]:
    """Folder dan nama yang belum dipakai dokumen, item lain, atau file di storage."""
    category = db.get(Category, item.category_id)
    collective = db.get(CollectiveNumber, item.collective_id)
    company = db.get(Company, collective.company_id)
    values = dict(category=category.code, month=item.period_month, year=item.period_year,
                  nokol=collective.nokol, company=company.name)
    folder = naming.build_folder(settings.folder_template, **values)

    def candidate(suffix: int) -> str:
        return naming.build_filename(settings.filename_template, ext=item.extension, label=item.label or "",
                                     suffix=suffix, **values)

    # Nama terpakai diambil sekali, bukan satu query per akhiran (_02, _03, ...).
    # Awalan 150 karakter tetap sama walau nama perusahaan dipotong untuk memberi tempat akhiran.
    stem = candidate(1).rsplit(".", 1)[0][:150]
    prefix = f"{folder}/{stem}".lower()
    used = set(db.scalars(select(Document.path_key).where(Document.path_key.startswith(prefix, autoescape=True))))
    used.update(db.scalars(select(UploadItem.path_key).where(
        UploadItem.path_key.startswith(prefix, autoescape=True), UploadItem.id != item.id,
        UploadItem.status.in_(("ready", "queued", "processing")))))

    suffix = 1
    while True:
        name = candidate(suffix)
        path = f"{folder}/{name}"
        if path.lower() not in used and not storage.exists(path):
            return folder, name
        suffix += 1
