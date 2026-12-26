from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..audit import client_ip, record
from ..deps import COOKIE_NAME, current_user, get_db
from ..models import AuthSession, User, utcnow
from ..schemas import UserOut, public_user
from ..security import hash_token, new_token, verify_dummy, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])

GENERIC_FAILURE = "Username atau password salah"


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=256)


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)) -> dict:
    settings = request.app.state.settings
    username = body.username.strip()
    ip = client_ip(request)
    now = utcnow()

    user = db.scalar(select(User).where(User.username == username))
    if user is None:
        verify_dummy(body.password)
        record(db, actor_id=None, action="login_failed", target=username, ip=ip)
        db.commit()
        raise HTTPException(status_code=401, detail=GENERIC_FAILURE)

    if user.locked_until and user.locked_until > now:
        raise HTTPException(status_code=423, detail="Akun dikunci sementara karena terlalu banyak percobaan gagal")

    if not user.is_active or not verify_password(user.password_hash, body.password):
        user.failed_logins += 1
        if user.failed_logins >= settings.max_failed_logins:
            user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
            user.failed_logins = 0
        record(db, actor_id=user.id, action="login_failed", target=username, ip=ip)
        db.commit()
        raise HTTPException(status_code=401, detail=GENERIC_FAILURE)

    user.failed_logins = 0
    user.locked_until = None
    db.execute(delete(AuthSession).where(AuthSession.expires_at <= now))

    token = new_token()
    db.add(
        AuthSession(
            token_hash=hash_token(token),
            user_id=user.id,
            created_at=now,
            expires_at=now + timedelta(hours=settings.session_ttl_hours),
        )
    )
    record(db, actor_id=user.id, action="login_success", ip=ip)
    db.commit()

    response.set_cookie(
        COOKIE_NAME,
        token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
        max_age=settings.session_ttl_hours * 3600,
        path="/",
    )
    return {"user": public_user(user)}


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> dict:
    token = request.cookies.get(COOKIE_NAME)
    if token:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == hash_token(token)))
    record(db, actor_id=user.id, action="logout", ip=client_ip(request))
    db.commit()
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"ok": True}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)) -> dict:
    return public_user(user)
