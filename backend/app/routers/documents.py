"""Pencarian dan unduh dokumen. Pencarian hanya lewat database, tidak memindai storage."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import BigInteger, String, case, cast, func, or_, select
from sqlalchemy.orm import Session

from ..audit import client_ip, record
from ..deps import current_user, get_db, require_roles
from ..models import (
    Category, CollectiveNumber, Company, Document, DocumentEvent, User, utcnow,
)
from ..uploads import free_path

router = APIRouter(prefix="/api/documents", tags=["documents"])


def _visible(query):
    """Hanya dokumen yang sudah tersimpan. Semua role boleh melihat semua jenis file."""
    return query.where(Document.status == "stored")


# NPP disimpan di users.username. Akun terhapus diberi awalan "hapus-{id}-" (lihat users.py), jadi awalannya dibuang.
NPP = case((User.deleted_at.is_not(None), func.substr(User.username, func.length(cast(User.id, String)) + 8)),
           else_=User.username)

# Kolom yang boleh diurutkan. Nama dari klien tidak pernah masuk ke SQL secara langsung.
SORTS = {
    "filename": (func.lower(Document.current_filename),),
    "category": (Category.code,),
    "period": (Document.period_year, Document.period_month),
    "nokol": (cast(CollectiveNumber.nokol, BigInteger), CollectiveNumber.nokol),
    "company": (Company.name,),
    "uploaded": (Document.uploaded_at,),
    "uploader": (func.lower(User.full_name),),
    "npp": (func.length(NPP), NPP),  # panjang dulu agar 999 berada sebelum 1234
}


def _utc(value: datetime) -> datetime:
    """Waktu disimpan sebagai UTC tanpa zona; samakan batas filter dengan itu."""
    return value.astimezone(timezone.utc).replace(tzinfo=None) if value.tzinfo else value


@router.get("")
def search(
    q: str = Query("", max_length=100),
    history: bool = False,  # riwayat upload: Operator hanya melihat unggahannya sendiri
    category_id: int | None = None,
    month: int | None = Query(None, ge=1, le=12),
    year: int | None = Query(None, ge=2000, le=2099),
    nokol: str = Query("", max_length=30),
    uploaded_from: datetime | None = None,  # inklusif
    uploaded_before: datetime | None = None,  # eksklusif
    sort: str = Query("", pattern="^(|filename|category|period|nokol|company|uploaded|uploader|npp)$"),
    order: str = Query("asc", pattern="^(asc|desc)$"),
    page: int = Query(1, ge=1),
    size: int = Query(25, ge=1, le=100),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> dict:
    query = _visible(
        select(Document, Category.code, CollectiveNumber.nokol, Company.name, User.full_name, NPP.label("npp"))
        .join(Category, Category.id == Document.category_id)
        .join(CollectiveNumber, CollectiveNumber.id == Document.collective_id)
        .join(Company, Company.id == CollectiveNumber.company_id)
        .join(User, User.id == Document.uploaded_by))
    # Setiap kata harus cocok. Angka dianggap awalan NOKOL (atau tahun), supaya "2" tidak cocok dengan semua tanggal.
    words = q.split()[:8]
    for word in words:
        if word.isdigit():
            matches = [CollectiveNumber.nokol.startswith(word)]
            if len(word) == 4:
                matches.append(Document.period_year == int(word))
        else:
            matches = [column.icontains(word, autoescape=True) for column in (
                Document.current_filename, Document.original_filename, Company.name, Document.doc_code)]
        query = query.where(or_(*matches))
    for column, value in ((Document.category_id, category_id), (Document.period_month, month),
                          (Document.period_year, year), (CollectiveNumber.nokol, nokol.strip() or None)):
        if value is not None:
            query = query.where(column == value)
    if history:
        if user.role == "viewer":
            raise HTTPException(403, "Riwayat upload hanya untuk Administrator dan Operator")
        if user.role != "admin":
            query = query.where(Document.uploaded_by == user.id)
    if uploaded_from is not None:
        query = query.where(Document.uploaded_at >= _utc(uploaded_from))
    if uploaded_before is not None:
        query = query.where(Document.uploaded_at < _utc(uploaded_before))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    exact = [(CollectiveNumber.nokol == w).desc() for w in words if w.isdigit()]  # NOKOL persis tampil lebih dulu
    if sort:
        ordering = [column.desc() if order == "desc" else column.asc() for column in SORTS[sort]]
    else:
        ordering = [*exact, Document.uploaded_at.desc()]
    rows = db.execute(query.order_by(*ordering, Document.id)
                      .offset((page - 1) * size).limit(size)).all()
    return {"page": page, "size": size, "total": total, "items": [{
        "id": d.id, "doc_code": d.doc_code, "filename": d.current_filename,
        "original_filename": d.original_filename, "category": code, "month": d.period_month,
        "year": d.period_year, "nokol": number, "company": company, "size_bytes": d.size_bytes, "category_id": d.category_id, "label": d.label or "",
        "uploaded_by": uploader,
        # Akun lama yang login-nya memakai huruf tidak punya NPP.
        "uploaded_by_npp": npp if npp.isascii() and npp.isdigit() else None,
        "uploaded_at": d.uploaded_at.isoformat() + "Z",
    } for d, code, number, company, uploader, npp in rows]}


@router.get("/{document_id}/download")
def download(document_id: str, request: Request, user: User = Depends(current_user),
             db: Session = Depends(get_db)) -> FileResponse:
    document = db.scalar(_visible(select(Document)).where(Document.id == document_id))
    # 404 (bukan 403) agar keberadaan dokumen kategori lain tidak bocor.
    if document is None:
        raise HTTPException(404, "Dokumen tidak ditemukan")
    path = request.app.state.storage.local_path(document.storage_path)
    if not path.is_file():
        raise HTTPException(404, "File tidak ada di storage. Hubungi administrator.")
    record(db, actor_id=user.id, action="document_downloaded", target=document.doc_code, ip=client_ip(request))
    db.add(DocumentEvent(document_id=document.id, actor_id=user.id, action="downloaded"))
    db.commit()
    return FileResponse(path, filename=document.current_filename, media_type="application/octet-stream",
                        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "no-store"})


class DocumentPatch(BaseModel):
    category_id: int
    month: int = Field(ge=1, le=12)
    year: int = Field(ge=2000, le=2099)
    nokol: str = Field(min_length=1, max_length=30)
    label: str = Field(default="", max_length=60)


def _own_document(db: Session, document_id: str, user: User) -> Document:
    """Operator hanya boleh mengubah unggahannya sendiri; Administrator semuanya."""
    document = db.scalar(_visible(select(Document)).where(Document.id == document_id))
    if document is None:
        raise HTTPException(404, "Dokumen tidak ditemukan")
    if user.role != "admin" and document.uploaded_by != user.id:
        raise HTTPException(403, "Anda hanya bisa mengubah dokumen yang Anda upload sendiri")
    return document


def _relocate(storage, source: str, target: str) -> None:
    if source.lower() == target.lower():  # hanya beda huruf besar/kecil: lewat nama sementara
        temporary = f"{source}.pindah"
        storage.move(source, temporary)
        source = temporary
    storage.move(source, target)


def _move_and_commit(db: Session, storage, document: Document, target: str) -> None:
    """Memindahkan file lalu menyimpan metadata; file dikembalikan bila penyimpanan gagal."""
    source = document.storage_path
    if target != source:
        if not storage.exists(source):
            raise HTTPException(409, "File tidak ada di storage. Hubungi administrator.")
        try:
            _relocate(storage, source, target)
        except OSError:
            raise HTTPException(409, "File tidak bisa dipindahkan. Coba lagi.") from None
    document.storage_path, document.path_key = target, target.lower()
    document.version += 1
    try:
        db.commit()
    except Exception:
        db.rollback()
        if target != source:
            _relocate(storage, target, source)
        raise


def _snapshot(d: Document) -> dict:
    return {"filename": d.current_filename, "path": d.storage_path, "category_id": d.category_id,
            "month": d.period_month, "year": d.period_year, "collective_id": d.collective_id}


@router.patch("/{document_id}")
def rename(document_id: str, body: DocumentPatch, request: Request,
           user: User = Depends(require_roles("admin", "operator")), db: Session = Depends(get_db)) -> dict:
    """Mengubah data pembentuk nama; nama dan folder disusun ulang dengan aturan yang sama seperti upload."""
    document = _own_document(db, document_id, user)
    category = db.get(Category, body.category_id)
    if category is None or (not category.is_active and category.id != document.category_id):
        raise HTTPException(422, "Jenis file tidak ditemukan atau tidak aktif")
    collective = db.scalar(select(CollectiveNumber).where(CollectiveNumber.nokol == body.nokol.strip()))
    if collective is None:
        raise HTTPException(422, "NOKOL belum terdaftar")
    if not collective.is_active and collective.id != document.collective_id:
        raise HTTPException(422, f"NOKOL {collective.nokol} nonaktif")
    label = body.label.strip()
    changed = (body.category_id, body.month, body.year, collective.id, label) != (
        document.category_id, document.period_month, document.period_year, document.collective_id, document.label or "")
    if not changed:
        return {"filename": document.current_filename}

    before = _snapshot(document)
    document.category_id, document.collective_id = category.id, collective.id
    document.period_month, document.period_year, document.label = body.month, body.year, label or None
    state = request.app.state
    folder, name = free_path(db, state.storage, state.settings, document, own_key=document.path_key)
    document.current_filename = name
    target = f"{folder}/{name}"
    after = {**_snapshot(document), "path": target}
    db.add(DocumentEvent(document_id=document.id, actor_id=user.id, action="renamed",
                         before_value=before, after_value=after))
    record(db, actor_id=user.id, action="document_renamed", target=document.doc_code,
           detail={"before": before["filename"], "after": name}, ip=client_ip(request))
    _move_and_commit(db, state.storage, document, target)
    return {"filename": name}


@router.delete("/{document_id}")
def delete_document(document_id: str, request: Request,
                    user: User = Depends(require_roles("admin", "operator")), db: Session = Depends(get_db)) -> dict:
    """Dokumen hilang dari aplikasi, tetapi file dipindah ke folder _TERHAPUS (tidak dimusnahkan)."""
    document = _own_document(db, document_id, user)
    before = _snapshot(document)
    target = f"_TERHAPUS/{document.id}/{document.current_filename}"
    document.status, document.updated_at = "deleted", utcnow()
    db.add(DocumentEvent(document_id=document.id, actor_id=user.id, action="deleted",
                         before_value=before, after_value={"path": target}))
    record(db, actor_id=user.id, action="document_deleted", target=document.doc_code,
           detail={"filename": document.current_filename}, ip=client_ip(request))
    _move_and_commit(db, request.app.state.storage, document, target)
    return {"ok": True}
