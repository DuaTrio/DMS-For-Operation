import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..audit import record
from ..deps import current_user, get_db, require_roles
from ..models import Category, User, UserCategoryAccess

router = APIRouter(prefix="/api/categories", tags=["categories"])

CODE_RE = re.compile(r"^[A-Z0-9_]{2,40}$")


def normalize_code(raw: str) -> str:
    """Kode kategori dipakai di nama folder dan nama file: huruf besar, spasi dan tanda hubung jadi '_'."""
    return re.sub(r"[\s\-]+", "_", raw.strip().upper()).strip("_")


def category_out(c: Category) -> dict:
    return {"id": c.id, "code": c.code, "name": c.name, "keywords": c.keywords or [], "is_active": c.is_active}


class CategoryIn(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    name: str = Field(min_length=1, max_length=128)
    keywords: list[str] = Field(default_factory=list, max_length=50)


class CategoryPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=128)
    keywords: list[str] | None = Field(default=None, max_length=50)
    is_active: bool | None = None


@router.get("")
def list_categories(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    q = select(Category).order_by(Category.code)
    if user.role != "admin":
        # Operator dan Viewer hanya melihat kategori yang diizinkan dan masih aktif.
        allowed = select(UserCategoryAccess.category_id).where(UserCategoryAccess.user_id == user.id)
        q = q.where(Category.is_active.is_(True), Category.id.in_(allowed))
    return [category_out(c) for c in db.scalars(q)]


@router.post("", status_code=201)
def create_category(
    body: CategoryIn,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> dict:
    code = normalize_code(body.code)
    if not CODE_RE.match(code):
        raise HTTPException(422, "Kode hanya boleh huruf, angka, dan '_' (2–40 karakter)")
    if db.scalar(select(Category).where(Category.code == code)):
        raise HTTPException(409, f"Kategori {code} sudah ada")
    cat = Category(code=code, name=body.name.strip(), keywords=[k.strip().upper() for k in body.keywords if k.strip()])
    db.add(cat)
    db.flush()
    record(db, actor_id=admin.id, action="category_created", target=code, detail={"name": cat.name})
    db.commit()
    return category_out(cat)


@router.patch("/{category_id}")
def update_category(
    category_id: int,
    body: CategoryPatch,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> dict:
    cat = db.get(Category, category_id)
    if cat is None:
        raise HTTPException(404, "Kategori tidak ditemukan")
    before = category_out(cat)
    if body.name is not None:
        cat.name = body.name.strip()
    if body.keywords is not None:
        cat.keywords = [k.strip().upper() for k in body.keywords if k.strip()]
    if body.is_active is not None:
        cat.is_active = body.is_active
    record(
        db,
        actor_id=admin.id,
        action="category_updated",
        target=cat.code,
        detail={"before": before, "after": category_out(cat)},
    )
    db.commit()
    return category_out(cat)
