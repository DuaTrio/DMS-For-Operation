import csv
import io
import re

from fastapi import APIRouter, Depends, HTTPException, Request, Response, UploadFile
from openpyxl import Workbook
from pydantic import BaseModel, Field
from sqlalchemy import BigInteger, cast, func, or_, select
from sqlalchemy.orm import Session

from ..audit import client_ip, record
from ..deps import current_user, get_db, require_roles
from ..models import Company, CollectiveNumber, User

router = APIRouter(prefix="/api/master", tags=["master"])


def normalize_company(name: str) -> str:
    return " ".join(name.split()).upper()


def _page(page: int, size: int) -> tuple[int, int]:
    return max(page, 1), min(max(size, 1), 200)


class CompanyIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)


class NokolIn(BaseModel):
    nokol: str
    company_id: int


def _valid_nokol(value: str, min_len: int, max_len: int) -> str | None:
    """Mengembalikan pesan kesalahan, atau None bila valid. NOKOL hanya digit."""
    if not re.fullmatch(rf"\d{{{min_len},{max_len}}}", value):
        return f"NOKOL harus {min_len}–{max_len} digit angka"
    return None


@router.get("/companies")
def list_companies(
    q: str = "",
    page: int = 1,
    size: int = 50,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> dict:
    page, size = _page(page, size)
    stmt = select(Company)
    if q.strip():
        stmt = stmt.where(Company.name.contains(normalize_company(q)))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(Company.name).offset((page - 1) * size).limit(size)).all()
    items = []
    for c in rows:
        nokols = list(db.scalars(select(CollectiveNumber.nokol).where(CollectiveNumber.company_id == c.id).order_by(CollectiveNumber.nokol)))
        items.append({"id": c.id, "name": c.name, "nokol": nokols})
    return {"items": items, "page": page, "size": size, "total": total}


@router.post("/companies", status_code=201)
def create_company(body: CompanyIn, actor: User = Depends(require_roles("admin", "operator")), db: Session = Depends(get_db)) -> dict:
    name = normalize_company(body.name)
    if db.scalar(select(Company).where(Company.name == name)):
        raise HTTPException(409, "Perusahaan sudah terdaftar")
    c = Company(name=name)
    db.add(c)
    db.flush()
    record(db, actor_id=actor.id, action="company_created", target=name)
    db.commit()
    return {"id": c.id, "name": c.name, "nokol": []}


@router.get("/nokol")
def list_nokol(
    q: str = "",
    page: int = 1,
    size: int = 50,
    active_only: bool = False,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> dict:
    page, size = _page(page, size)
    term = q.strip()
    stmt = select(CollectiveNumber, Company).join(Company, Company.id == CollectiveNumber.company_id)
    if active_only:
        stmt = stmt.where(CollectiveNumber.is_active.is_(True))
    if term:
        if term.isdigit():
            # Pencarian NOKOL: digit boleh berada di mana saja, supaya sugesti muncul saat diketik.
            stmt = stmt.where(CollectiveNumber.nokol.contains(term))
        else:
            stmt = stmt.where(Company.name.contains(normalize_company(term)))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.execute(stmt.order_by(
        (CollectiveNumber.nokol == term).desc(),  # yang persis sama tampil paling atas
        cast(CollectiveNumber.nokol, BigInteger), CollectiveNumber.nokol).offset((page - 1) * size).limit(size)).all()
    items = [{"nokol": n.nokol, "company_id": c.id, "company_name": c.name, "is_active": n.is_active} for n, c in rows]
    return {"items": items, "page": page, "size": size, "total": total}


@router.post("/nokol", status_code=201)
def create_nokol(
    body: NokolIn,
    request: Request,
    actor: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> dict:
    settings = request.app.state.settings
    nokol = body.nokol.strip()
    problem = _valid_nokol(nokol, settings.nokol_min_len, settings.nokol_max_len)
    if problem:
        raise HTTPException(422, problem)
    if db.get(Company, body.company_id) is None:
        raise HTTPException(422, "Perusahaan tidak ditemukan")
    if existing := db.scalar(select(CollectiveNumber).where(CollectiveNumber.nokol == nokol)):
        note = "" if existing.is_active else " (nonaktif)"
        raise HTTPException(409, f"NOKOL {nokol} sudah terdaftar{note}")
    db.add(CollectiveNumber(nokol=nokol, company_id=body.company_id))
    record(db, actor_id=actor.id, action="nokol_created", target=nokol, detail={"company_id": body.company_id}, ip=client_ip(request))
    db.commit()
    return {"nokol": nokol, "company_id": body.company_id}


class NokolStatusIn(BaseModel):
    is_active: bool


@router.patch("/companies/{company_id}")
def rename_company(
    company_id: int,
    body: CompanyIn,
    request: Request,
    actor: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> dict:
    """Nama file dokumen yang sudah tersimpan sengaja tidak diubah."""
    company = db.get(Company, company_id)
    if company is None:
        raise HTTPException(404, "Perusahaan tidak ditemukan")
    name = normalize_company(body.name)
    if len(name) < 2:
        raise HTTPException(422, "Nama perusahaan minimal 2 karakter")
    if name != company.name:
        if db.scalar(select(Company).where(Company.name == name)):
            raise HTTPException(409, f"Perusahaan {name} sudah terdaftar")
        record(db, actor_id=actor.id, action="company_renamed", target=name,
               detail={"before": company.name, "after": name}, ip=client_ip(request))
        company.name = name
        db.commit()
    return {"id": company.id, "name": company.name}


@router.patch("/nokol/{nokol}")
def set_nokol_status(
    nokol: str,
    body: NokolStatusIn,
    request: Request,
    actor: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> dict:
    row = db.scalar(select(CollectiveNumber).where(CollectiveNumber.nokol == nokol))
    if row is None:
        raise HTTPException(404, "NOKOL tidak ditemukan")
    if row.is_active != body.is_active:
        row.is_active = body.is_active
        record(db, actor_id=actor.id, action="nokol_activated" if body.is_active else "nokol_deactivated",
               target=nokol, ip=client_ip(request))
        db.commit()
    return {"nokol": nokol, "is_active": row.is_active}


@router.get("/nokol/export")
def export_nokol(
    request: Request,
    actor: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> Response:
    """Seluruh NOKOL dan perusahaan sebagai .xlsx. Semua sel bertipe teks."""
    rows = db.execute(
        select(CollectiveNumber.nokol, Company.name, CollectiveNumber.is_active)
        .join(Company, Company.id == CollectiveNumber.company_id)
        .order_by(cast(CollectiveNumber.nokol, BigInteger), CollectiveNumber.nokol)).all()
    book = Workbook()
    sheet = book.active
    sheet.title = "NOKOL"
    sheet.append(["NOKOL", "Perusahaan", "Status"])
    for nokol, company, active in rows:
        sheet.append([nokol, company, "Aktif" if active else "Nonaktif"])
    for row in sheet.iter_rows():
        for cell in row:
            cell.data_type = "s"  # nama berawalan "=" tidak boleh dibaca sebagai rumus
    sheet.freeze_panes = "A2"
    sheet.column_dimensions["A"].width = 18
    sheet.column_dimensions["B"].width = 48
    sheet.column_dimensions["C"].width = 12
    out = io.BytesIO()
    book.save(out)
    record(db, actor_id=actor.id, action="nokol_exported", target="nokol.xlsx",
           detail={"rows": len(rows)}, ip=client_ip(request))
    db.commit()
    return Response(out.getvalue(), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": 'attachment; filename="data-nokol.xlsx"', "Cache-Control": "no-store"})


@router.post("/nokol/import")
def import_nokol(
    request: Request,
    file: UploadFile,
    actor: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
) -> dict:
    """Impor CSV dengan kolom: nokol,company. Baris yang salah dilaporkan; baris lain tetap diproses."""
    settings = request.app.state.settings
    raw = file.file.read(settings.max_import_bytes + 1)
    if len(raw) > settings.max_import_bytes:
        raise HTTPException(413, "Berkas terlalu besar")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(422, "Berkas harus UTF-8") from None

    reader = csv.DictReader(io.StringIO(text))
    headers = {(h or "").strip().lower() for h in (reader.fieldnames or [])}
    if not {"nokol", "company"} <= headers:
        raise HTTPException(422, "Kolom wajib: nokol, company")

    existing_nokol = set(db.scalars(select(CollectiveNumber.nokol)))
    companies: dict[str, Company] = {c.name: c for c in db.scalars(select(Company))}
    seen_in_file: set[str] = set()
    created_nokol = created_companies = skipped = 0
    errors: list[dict] = []

    for line_no, row in enumerate(reader, start=2):
        row = {(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
        nokol, company_raw = row.get("nokol", ""), row.get("company", "")
        problem = _valid_nokol(nokol, settings.nokol_min_len, settings.nokol_max_len)
        if not problem and not company_raw:
            problem = "Nama perusahaan kosong"
        if problem:
            errors.append({"line": line_no, "reason": problem})
            continue
        if nokol in existing_nokol or nokol in seen_in_file:
            skipped += 1
            continue
        name = normalize_company(company_raw)
        if len(name) > 200:
            errors.append({"line": line_no, "reason": "Nama perusahaan terlalu panjang"})
            continue
        company = companies.get(name)
        if company is None:
            company = Company(name=name)
            db.add(company)
            db.flush()
            companies[name] = company
            created_companies += 1
        db.add(CollectiveNumber(nokol=nokol, company_id=company.id))
        seen_in_file.add(nokol)
        created_nokol += 1

    record(
        db,
        actor_id=actor.id,
        action="nokol_imported",
        target=file.filename,
        detail={"created_nokol": created_nokol, "created_companies": created_companies, "skipped": skipped, "errors": len(errors)},
        ip=client_ip(request),
    )
    db.commit()
    return {
        "created_nokol": created_nokol,
        "created_companies": created_companies,
        "skipped_existing": skipped,
        "errors": errors[:200],
        "error_count": len(errors),
    }
