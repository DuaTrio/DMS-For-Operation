import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..audit import record
from ..deps import get_db, require_roles
from ..models import ROLES, AuthSession, Category, User, UserCategoryAccess
from ..schemas import public_user
from ..security import hash_password, password_problem

router = APIRouter(prefix="/api/users", tags=["users"])

USERNAME_RE = re.compile(r"^[a-z0-9._-]{3,64}$")


class UserCreate(BaseModel):
    username: str
    full_name: str = Field(min_length=1, max_length=128)
    password: str
    role: str
    category_ids: list[int] = Field(default_factory=list)


class UserPatch(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=128)
    role: str | None = None
    is_active: bool | None = None
    password: str | None = None


class CategoryAccessIn(BaseModel):
    category_ids: list[int]


def _validate_role(role: str) -> None:
    if role not in ROLES:
        raise HTTPException(422, "Role harus admin, operator, atau viewer")


def _check_category_ids(db: Session, ids: list[int]) -> None:
    if not ids:
        return
    found = set(db.scalars(select(Category.id).where(Category.id.in_(ids))))
    missing = sorted(set(ids) - found)
    if missing:
        raise HTTPException(422, f"Kategori tidak ditemukan: {missing}")


def _active_admin_count(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(User).where(User.role == "admin", User.is_active.is_(True))) or 0


@router.get("", dependencies=[Depends(require_roles("admin"))])
def list_users(db: Session = Depends(get_db)) -> list[dict]:
    users = list(db.scalars(select(User).order_by(User.username).limit(500)))
    access: dict[int, list[int]] = {}
    for row in db.scalars(select(UserCategoryAccess)):
        access.setdefault(row.user_id, []).append(row.category_id)
    return [{**public_user(u), "category_ids": sorted(access.get(u.id, []))} for u in users]


@router.post("", status_code=201, dependencies=[Depends(require_roles("admin"))])
def create_user(body: UserCreate, admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)) -> dict:
    username = body.username.strip().lower()
    if not USERNAME_RE.match(username):
        raise HTTPException(422, "Username 3–64 karakter: huruf kecil, angka, '.', '_', '-'")
    _validate_role(body.role)
    problem = password_problem(body.password)
    if problem:
        raise HTTPException(422, problem)
    if db.scalar(select(User).where(User.username == username)):
        raise HTTPException(409, "Username sudah dipakai")
    _check_category_ids(db, body.category_ids)

    user = User(username=username, full_name=body.full_name.strip(), password_hash=hash_password(body.password), role=body.role)
    db.add(user)
    db.flush()
    for cid in set(body.category_ids):
        db.add(UserCategoryAccess(user_id=user.id, category_id=cid))
    record(db, actor_id=admin.id, action="user_created", target=username, detail={"role": body.role})
    db.commit()
    return public_user(user)


@router.patch("/{user_id}")
def update_user(
    user_id: int,
    body: UserPatch,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "Pengguna tidak ditemukan")

    new_role = body.role if body.role is not None else user.role
    if body.role is not None:
        _validate_role(body.role)
    new_active = body.is_active if body.is_active is not None else user.is_active

    losing_admin = user.role == "admin" and user.is_active and (new_role != "admin" or not new_active)
    if user.id == admin.id and losing_admin:
        raise HTTPException(400, "Anda tidak bisa menurunkan role atau menonaktifkan akun sendiri")
    if losing_admin and _active_admin_count(db) <= 1:
        raise HTTPException(400, "Harus tersisa minimal satu administrator aktif")

    changes: dict = {}
    if body.full_name is not None and body.full_name.strip() != user.full_name:
        changes["full_name"] = body.full_name.strip()
    if new_role != user.role:
        changes["role"] = {"from": user.role, "to": new_role}
    if new_active != user.is_active:
        changes["is_active"] = {"from": user.is_active, "to": new_active}
    if body.password is not None:
        problem = password_problem(body.password)
        if problem:
            raise HTTPException(422, problem)
        changes["password"] = "diubah"

    if body.full_name is not None:
        user.full_name = body.full_name.strip()
    user.role = new_role
    user.is_active = new_active
    if body.password is not None:
        user.password_hash = hash_password(body.password)

    # Perubahan kredensial, role, atau status menghentikan sesi aktif pengguna tersebut.
    if changes and ("role" in changes or "is_active" in changes or "password" in changes):
        db.execute(delete(AuthSession).where(AuthSession.user_id == user.id))

    if changes:
        record(db, actor_id=admin.id, action="user_updated", target=user.username, detail=changes)
    db.commit()
    return public_user(user)


# Catatan: 'changes' untuk password tidak menyimpan nilainya, hanya tanda bahwa berubah.


@router.put("/{user_id}/categories", dependencies=[Depends(require_roles("admin"))])
def set_category_access(user_id: int, body: CategoryAccessIn, admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "Pengguna tidak ditemukan")
    _check_category_ids(db, body.category_ids)
    db.execute(delete(UserCategoryAccess).where(UserCategoryAccess.user_id == user.id))
    for cid in set(body.category_ids):
        db.add(UserCategoryAccess(user_id=user.id, category_id=cid))
    record(db, actor_id=admin.id, action="category_access_set", target=user.username, detail={"category_ids": sorted(set(body.category_ids))})
    db.commit()
    return {"user_id": user.id, "category_ids": sorted(set(body.category_ids))}
