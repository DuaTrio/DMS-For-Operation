"""Pencarian dan unduh dokumen. Pencarian hanya lewat database, tidak memindai storage."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse
from sqlalchemy import BigInteger, cast, func, or_, select
from sqlalchemy.orm import Session

from ..audit import client_ip, record
from ..deps import current_user, get_db
from ..models import (
    Category, CollectiveNumber, Company, Document, DocumentEvent, User, UserCategoryAccess,
)

router = APIRouter(prefix="/api/documents", tags=["documents"])


def _visible(query, user: User):
    """Membatasi ke dokumen tersimpan pada kategori yang diizinkan untuk pengguna."""
    query = query.where(Document.status == "stored")
    if user.role != "admin":
        query = query.where(Document.category_id.in_(
            select(UserCategoryAccess.category_id).where(UserCategoryAccess.user_id == user.id)))
    return query


# Kolom yang boleh diurutkan. Nama dari klien tidak pernah masuk ke SQL secara langsung.
SORTS = {
    "filename": (func.lower(Document.current_filename),),
    "category": (Category.code,),
    "period": (Document.period_year, Document.period_month),
    "nokol": (cast(CollectiveNumber.nokol, BigInteger), CollectiveNumber.nokol),
    "company": (Company.name,),
    "uploaded": (Document.uploaded_at,),
    "uploader": (func.lower(User.full_name),),
}


def _utc(value: datetime) -> datetime:
    """Waktu disimpan sebagai UTC tanpa zona; samakan batas filter dengan itu."""
    return value.astimezone(timezone.utc).replace(tzinfo=None) if value.tzinfo else value


@router.get("")
def search(
    q: str = Query("", max_length=100),
    category_id: int | None = None,
    month: int | None = Query(None, ge=1, le=12),
    year: int | None = Query(None, ge=2000, le=2099),
    nokol: str = Query("", max_length=30),
    uploaded_from: datetime | None = None,  # inklusif
    uploaded_before: datetime | None = None,  # eksklusif
    sort: str = Query("", pattern="^(|filename|category|period|nokol|company|uploaded|uploader)$"),
    order: str = Query("asc", pattern="^(asc|desc)$"),
    page: int = Query(1, ge=1),
    size: int = Query(25, ge=1, le=100),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> dict:
    query = _visible(
        select(Document, Category.code, CollectiveNumber.nokol, Company.name, User.full_name)
        .join(Category, Category.id == Document.category_id)
        .join(CollectiveNumber, CollectiveNumber.id == Document.collective_id)
        .join(Company, Company.id == CollectiveNumber.company_id)
        .join(User, User.id == Document.uploaded_by), user)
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
        "year": d.period_year, "nokol": number, "company": company, "size_bytes": d.size_bytes,
        "uploaded_by": uploader, "uploaded_at": d.uploaded_at.isoformat() + "Z",
    } for d, code, number, company, uploader in rows]}


@router.get("/{document_id}/download")
def download(document_id: str, request: Request, user: User = Depends(current_user),
             db: Session = Depends(get_db)) -> FileResponse:
    document = db.scalar(_visible(select(Document), user).where(Document.id == document_id))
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
