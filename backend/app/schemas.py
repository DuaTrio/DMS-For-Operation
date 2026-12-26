from pydantic import BaseModel

from .models import User


class UserOut(BaseModel):
    id: int
    username: str
    full_name: str
    role: str
    is_active: bool


def public_user(user: User) -> dict:
    """Bentuk pengguna untuk respons. Hash password tidak pernah ikut keluar."""
    return {
        "id": user.id,
        "username": user.username,
        "full_name": user.full_name,
        "role": user.role,
        "is_active": user.is_active,
    }


class Page(BaseModel):
    page: int
    size: int
    total: int

