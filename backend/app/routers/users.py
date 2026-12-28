import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..audit import record
from ..deps import get_db, require_roles
from ..models import ROLES, AuditLog, AuthSession, Document, DocumentEvent, UploadBatch, User, utcnow
from ..schemas import public_user
from ..security import hash_password, password_problem

router = APIRouter(prefix="/api/users", tags=["users"])

# Kolom username berisi NPP. Akun lama yang memakai huruf tetap bisa login.
NPP_RE = re.compile(r"[0-9]{3,64}")
# Tabel yang menyimpan jejak pengguna; bila ada jejak, akun tidak boleh dibuang dari database.
HISTORY = (AuditLog.actor_id, Document.uploaded_by, UploadBatch.created_by, DocumentEvent.actor_id)


class UserCreate(BaseModel):
    username: str
    full_name: str = Field(min_length=1, max_length=128)
    password: str
    role: str


class UserPatch(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=128)
    role: str | None = None
    is_active: bool | None = None
    password: str | None = None


def _validate_role(role: str) -> None:
    if role not in ROLES:
        raise HTTPException(422, "Role harus admin, operator, atau viewer")


def _active_admin_count(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(User).where(User.role == "admin", User.is_active.is_(True))) or 0


def _has_history(db: Session, user_id: int) -> bool:
    return any(db.scalar(select(column).where(column == user_id).limit(1)) is not None for column in HISTORY)


def _get_user(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None or user.deleted_at is not None:
        raise HTTPException(404, "Pengguna tidak ditemukan")
    return user


@router.get("", dependencies=[Depends(require_roles("admin"))])
def list_users(db: Session = Depends(get_db)) -> list[dict]:
    users = db.scalars(select(User).where(User.deleted_at.is_(None)).order_by(func.lower(User.full_name)).limit(500))
    return [{**public_user(u), "has_history": _has_history(db, u.id)} for u in users]


@router.post("", status_code=201, dependencies=[Depends(require_roles("admin"))])
def create_user(body: UserCreate, admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)) -> dict:
    username = body.username.strip()
    if not NPP_RE.fullmatch(username):
        raise HTTPException(422, "NPP harus angka, minimal 3 digit")
    _validate_role(body.role)
    problem = password_problem(body.password)
    if problem:
        raise HTTPException(422, problem)
    if owner := db.scalar(select(User).where(User.username == username)):
        raise HTTPException(409, f"NPP {username} sudah dipakai oleh {owner.full_name}")

    user = User(username=username, full_name=body.full_name.strip(), password_hash=hash_password(body.password), role=body.role)
    db.add(user)
    db.flush()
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
    user = _get_user(db, user_id)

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


@router.delete("/{user_id}")
def delete_user(user_id: int, admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)) -> dict:
    user = _get_user(db, user_id)
    # Admin yang sedang login selalu tersisa, jadi cukup melarang hapus diri sendiri.
    if user.id == admin.id:
        raise HTTPException(400, "Anda tidak bisa menghapus akun sendiri")

    npp = user.username
    kept = _has_history(db, user.id)
    db.execute(delete(AuthSession).where(AuthSession.user_id == user.id))
    if kept:
        # Nama tetap ada untuk dokumen dan audit; NPP dibebaskan agar bisa didaftarkan lagi.
        user.deleted_at, user.is_active = utcnow(), False
        user.username = f"hapus-{user.id}-{npp}"[:64]
    else:
        db.delete(user)
    record(db, actor_id=admin.id, action="user_deleted", target=npp, detail={"full_name": user.full_name, "history_kept": kept})
    db.commit()
    return {"ok": True}
