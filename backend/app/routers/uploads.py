import csv
import io
import tempfile
import uuid
import zipfile
from pathlib import Path, PurePosixPath

from fastapi import APIRouter, Depends, Form, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from .. import uploads as service
from ..audit import client_ip, record
from ..deps import get_db, require_roles
from ..models import (
    Category, CollectiveNumber, Company, Document, UploadBatch, UploadItem, User,
)

router = APIRouter(prefix="/api/uploads", tags=["uploads"])
uploader = require_roles("admin", "operator")


class BatchIn(BaseModel):
    source: str = Field(default="files", pattern="^(files|folder|zip)$")


class ItemsPatch(BaseModel):
    item_ids: list[str] = Field(min_length=1, max_length=5000)
    category_id: int | None = None
    month: int | None = Field(default=None, ge=1, le=12)
    year: int | None = Field(default=None, ge=2000, le=2099)
    nokol: str | None = None
    keep_duplicate: bool | None = None
    label: str | None = Field(default=None, max_length=60)  # "" mengosongkan
    excluded: bool | None = None


def _batch(db: Session, batch_id: str, user: User, must_be_open: bool = False) -> UploadBatch:
    batch = db.get(UploadBatch, batch_id)
    # 404 (bukan 403) agar keberadaan batch orang lain tidak bocor.
    if batch is None or (user.role != "admin" and batch.created_by != user.id):
        raise HTTPException(404, "Batch tidak ditemukan")
    if must_be_open and batch.status != "open":
        raise HTTPException(409, "Batch sudah dibatalkan")
    return batch


def _items_out(db: Session, items: list[UploadItem]) -> list[dict]:
    codes = dict(db.execute(select(Category.id, Category.code)).all())
    ids = {i.collective_id for i in items if i.collective_id}
    nokols = {cid: (n, name) for cid, n, name in db.execute(
        select(CollectiveNumber.id, CollectiveNumber.nokol, Company.name)
        .join(Company, Company.id == CollectiveNumber.company_id)
        .where(CollectiveNumber.id.in_(ids)))}
    return [{
        "id": i.id, "original_filename": i.original_filename, "relative_path": i.relative_path,
        "size_bytes": i.size_bytes, "category_id": i.category_id, "category": codes.get(i.category_id),
        "month": i.period_month, "year": i.period_year,
        "nokol": nokols.get(i.collective_id, (None, None))[0],
        "company": nokols.get(i.collective_id, (None, None))[1],
        "proposed_filename": i.proposed_filename, "target_folder": i.target_folder,
        "label": i.label, "status": i.status, "message": i.message, "document_id": i.document_id,
    } for i in items]


def _summary(db: Session, batch: UploadBatch) -> dict:
    rows = db.execute(select(UploadItem.status, func.count(), func.coalesce(func.sum(UploadItem.size_bytes), 0))
                      .where(UploadItem.batch_id == batch.id).group_by(UploadItem.status)).all()
    counts = {status: count for status, count, _ in rows}
    return {
        "id": batch.id, "source": batch.source, "status": batch.status,
        "total": sum(counts.values()), "counts": counts,
        "stored_bytes": next((size for status, _, size in rows if status == "success"), 0),
        "in_progress": counts.get("queued", 0) + counts.get("processing", 0),
    }


@router.post("", status_code=201)
def create_batch(body: BatchIn, request: Request, user: User = Depends(uploader),
                 db: Session = Depends(get_db)) -> dict:
    batch = UploadBatch(id=uuid.uuid4().hex, created_by=user.id, source=body.source)
    db.add(batch)
    record(db, actor_id=user.id, action="batch_created", target=batch.id, ip=client_ip(request))
    db.commit()
    return _summary(db, batch)


@router.get("/{batch_id}")
def get_batch(batch_id: str, user: User = Depends(uploader), db: Session = Depends(get_db)) -> dict:
    return _summary(db, _batch(db, batch_id, user))


@router.get("/{batch_id}/items")
def list_items(batch_id: str, status: str = "", page: int = 1, size: int = 50,
               user: User = Depends(uploader), db: Session = Depends(get_db)) -> dict:
    batch = _batch(db, batch_id, user)
    page, size = max(page, 1), min(max(size, 1), 200)
    query = select(UploadItem).where(UploadItem.batch_id == batch.id)
    if status:
        query = query.where(UploadItem.status == status)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    items = list(db.scalars(query.order_by(UploadItem.seq).offset((page - 1) * size).limit(size)))
    return {"items": _items_out(db, items), "page": page, "size": size, "total": total}


def _owner(db: Session, batch: UploadBatch) -> User:
    return db.get(User, batch.created_by)


def _room(batch: UploadBatch, settings) -> None:
    if batch.item_count >= settings.max_batch_items:
        raise HTTPException(413, f"Maksimal {settings.max_batch_items} file per batch")


@router.post("/{batch_id}/files", status_code=201)
def upload_file(batch_id: str, request: Request, file: UploadFile, relative_path: str = Form(""),
                client_ref: str | None = Form(None, max_length=100),
                user: User = Depends(uploader), db: Session = Depends(get_db)) -> dict:
    state = request.app.state
    batch = _batch(db, batch_id, user, must_be_open=True)
    _room(batch, state.settings)
    item = service.receive(db, state.storage, state.settings, batch, _owner(db, batch), file.file,
                           relative_path or file.filename or "", client_ref)
    return _items_out(db, [item])[0]


def _entry_problem(info: zipfile.ZipInfo, settings) -> str | None:
    if info.flag_bits & 0x1:
        return "Entri ZIP terenkripsi"
    if info.file_size > settings.max_file_bytes:
        return "Ukuran file melebihi batas"
    if info.file_size > 1024 * 1024 and info.file_size > settings.max_zip_ratio * max(info.compress_size, 1):
        return "Rasio kompresi mencurigakan"
    return None


@router.post("/{batch_id}/zip", status_code=201)
def upload_zip(batch_id: str, request: Request, file: UploadFile,
               user: User = Depends(uploader), db: Session = Depends(get_db)) -> dict:
    state = request.app.state
    settings = state.settings
    batch = _batch(db, batch_id, user, must_be_open=True)
    with tempfile.TemporaryDirectory() as tmp:
        local = Path(tmp) / "upload.zip"
        with open(local, "wb") as handle:
            if service._copy_limited(file.file, handle, settings.max_zip_bytes) is None:
                raise HTTPException(413, "ZIP terlalu besar")
        try:
            archive = zipfile.ZipFile(local)
        except (zipfile.BadZipFile, OSError):
            raise HTTPException(422, "Berkas ZIP rusak") from None
        with archive:
            entries = [i for i in archive.infolist() if not i.is_dir()]
            # Seluruh arsip diperiksa dulu; arsip berbahaya ditolak utuh.
            for info in entries:
                name = info.filename.replace("\\", "/")
                if name.startswith("/") or ".." in PurePosixPath(name).parts or ":" in name:
                    raise HTTPException(422, "ZIP berisi path berbahaya")
            if len(entries) > settings.max_zip_entries:
                raise HTTPException(413, "Terlalu banyak file di dalam ZIP")
            if batch.item_count + len(entries) > settings.max_batch_items:
                raise HTTPException(413, "Batch melebihi batas jumlah file")
            if sum(i.file_size for i in entries) > settings.max_zip_total_bytes:
                raise HTTPException(413, "Isi ZIP terlalu besar")
            owner = _owner(db, batch)
            for number, info in enumerate(entries):
                reference = f"zip:{info.header_offset}:{info.CRC}:{number}"
                problem = _entry_problem(info, settings)
                try:
                    source = io.BytesIO() if problem else archive.open(info)
                    with source:
                        service.receive(db, state.storage, settings, batch, owner, source,
                                        info.filename, reference, problem)
                except (zipfile.BadZipFile, NotImplementedError, EOFError):
                    db.rollback()
                    service.receive(db, state.storage, settings, batch, owner, io.BytesIO(),
                                    info.filename, reference, "Entri ZIP rusak")
    record(db, actor_id=user.id, action="zip_uploaded", target=batch.id,
           detail={"entries": len(entries)}, ip=client_ip(request))
    db.commit()
    return _summary(db, batch)


@router.patch("/{batch_id}/items")
def edit_items(batch_id: str, body: ItemsPatch, request: Request,
               user: User = Depends(uploader), db: Session = Depends(get_db)) -> dict:
    state = request.app.state
    batch = _batch(db, batch_id, user, must_be_open=True)
    owner = _owner(db, batch)
    if body.category_id is not None and body.category_id not in service.active_category_ids(db):
        raise HTTPException(403, "Jenis dokumen tidak aktif")
    collective_id = None
    if body.nokol is not None:
        collective = db.scalar(select(CollectiveNumber).where(CollectiveNumber.nokol == body.nokol.strip()))
        if collective is None:
            raise HTTPException(422, "NOKOL belum terdaftar")
        if not collective.is_active:
            raise HTTPException(422, f"NOKOL {collective.nokol} nonaktif")
        collective_id = collective.id

    items = list(db.scalars(select(UploadItem).where(
        UploadItem.batch_id == batch.id, UploadItem.id.in_(body.item_ids)).order_by(UploadItem.seq)))
    # Item yang sudah punya pesanan dokumen tidak diubah; itu hanya boleh di-retry.
    editable = [i for i in items if i.document_id is None and (
        i.status in service.EDITABLE or (i.status == "skipped" and body.excluded is not None))]
    for item in editable:
        for attr, value in (("category_id", body.category_id), ("period_month", body.month),
                            ("period_year", body.year), ("collective_id", collective_id),
                            ("keep_duplicate", body.keep_duplicate)):
            if value is not None:
                setattr(item, attr, value)
        if body.label is not None:
            item.label = body.label.strip() or None
        item.status, item.message, item.path_key, item.attempts = "pending_classification", None, None, 0
        if body.excluded:
            item.status, item.message = "skipped", "Tidak disertakan"
            item.proposed_filename = item.target_folder = None
    db.commit()
    affected = list(editable)
    if body.excluded is not None:
        # Salinan lain bisa berubah status: bukan duplikat lagi, atau menjadi duplikat.
        ids = {i.id for i in editable}
        affected += [i for i in db.scalars(select(UploadItem).where(
            UploadItem.batch_id == batch.id, UploadItem.sha256.in_({i.sha256 for i in editable}),
            UploadItem.status.in_(("duplicate", "ready")), UploadItem.document_id.is_(None))
            .order_by(UploadItem.seq)) if i.id not in ids]
    for number, item in enumerate(affected, start=1):
        service.evaluate(db, state.storage, state.settings, item, owner)
        db.flush()
        if number % 100 == 0:  # lepaskan kunci database secara berkala
            db.commit()
    db.commit()
    return {"updated": len(editable), "skipped": len(body.item_ids) - len(editable),
            "items": _items_out(db, editable)}


@router.post("/{batch_id}/confirm")
def confirm(batch_id: str, request: Request, user: User = Depends(uploader),
            db: Session = Depends(get_db)) -> dict:
    state = request.app.state
    batch = _batch(db, batch_id, user, must_be_open=True)
    # Update massal agar database tidak terkunci lama. Nama final dan izin dicek lagi oleh worker.
    ready = (UploadItem.batch_id == batch.id, UploadItem.status == "ready")
    # Isi yang sama mungkin sudah disimpan batch lain sejak preview.
    db.execute(update(UploadItem).where(
        *ready, UploadItem.keep_duplicate.is_(False),
        UploadItem.sha256.in_(select(Document.sha256).where(Document.status == "stored")),
    ).values(status="duplicate", path_key=None, proposed_filename=None, target_folder=None,
             message="Isi sama dengan dokumen yang sudah tersimpan"),
        execution_options={"synchronize_session": False})
    queued = db.execute(update(UploadItem).where(*ready).values(
        status="queued", attempts=0, run_after=None), execution_options={"synchronize_session": False}).rowcount
    record(db, actor_id=user.id, action="batch_confirmed", target=batch.id,
           detail={"queued": queued}, ip=client_ip(request))
    db.commit()
    return {"queued": queued, **_summary(db, batch)}


@router.post("/{batch_id}/retry")
def retry(batch_id: str, request: Request, user: User = Depends(uploader),
          db: Session = Depends(get_db)) -> dict:
    batch = _batch(db, batch_id, user, must_be_open=True)
    result = db.execute(update(UploadItem).where(
        UploadItem.batch_id == batch.id, UploadItem.status == "failed",
    ).values(status="queued", attempts=0, run_after=None, message=None))
    record(db, actor_id=user.id, action="batch_retried", target=batch.id,
           detail={"queued": result.rowcount}, ip=client_ip(request))
    db.commit()
    return {"queued": result.rowcount, **_summary(db, batch)}


@router.post("/{batch_id}/cancel")
def cancel(batch_id: str, request: Request, user: User = Depends(uploader),
           db: Session = Depends(get_db)) -> dict:
    """Membuang file staging yang belum disimpan. Dokumen yang sudah tersimpan tidak disentuh."""
    storage = request.app.state.storage
    batch = _batch(db, batch_id, user, must_be_open=True)
    items = list(db.scalars(select(UploadItem).where(UploadItem.batch_id == batch.id)))
    if any(i.status in ("queued", "processing") for i in items):
        raise HTTPException(409, "Batch sedang diproses")
    staged = []
    for item in items:
        if item.status == "success":
            continue
        document = db.get(Document, item.document_id) if item.document_id else None
        if document is not None:
            if storage.exists(document.storage_path):
                continue  # file sudah di folder final: selesaikan dengan retry, jangan dibuang
            item.document_id = None
            db.flush()
            db.delete(document)
        if item.staging_path:
            staged.append(item.staging_path)
        item.status, item.path_key = "skipped", None
    batch.status = "cancelled"
    record(db, actor_id=user.id, action="batch_cancelled", target=batch.id, ip=client_ip(request))
    db.commit()
    for path in staged:
        storage.delete(path)
    return _summary(db, batch)


def _cell(value) -> str:
    text = "" if value is None else str(value)
    # Cegah formula injection saat CSV dibuka di Excel.
    return "'" + text if text.startswith(("=", "+", "-", "@", "\t", "\r")) else text


@router.get("/{batch_id}/report.csv")
def report(batch_id: str, user: User = Depends(uploader), db: Session = Depends(get_db)) -> Response:
    batch = _batch(db, batch_id, user)
    summary = _summary(db, batch)
    out = io.StringIO()
    writer = csv.writer(out)
    counts = summary["counts"]
    writer.writerows([
        ["total", summary["total"]], ["berhasil", counts.get("success", 0)], ["gagal", counts.get("failed", 0)],
        ["perlu_klasifikasi", counts.get("pending_classification", 0)], ["duplikat", counts.get("duplicate", 0)],
        ["tidak_valid", counts.get("invalid", 0)], ["ukuran_tersimpan_byte", summary["stored_bytes"]], [],
        ["nama_asli", "status", "nama_baru", "folder", "ukuran_byte", "keterangan"],
    ])
    for item in db.scalars(select(UploadItem).where(UploadItem.batch_id == batch.id).order_by(UploadItem.seq)):
        writer.writerow([_cell(v) for v in (item.original_filename, item.status, item.proposed_filename,
                                            item.target_folder, item.size_bytes, item.message)])
    return Response("\ufeff" + out.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="upload-{batch.id}.csv"'})
