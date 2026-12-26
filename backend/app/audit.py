from typing import Any

from fastapi import Request
from sqlalchemy.orm import Session

from .models import AuditLog


def client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def record(
    db: Session,
    *,
    actor_id: int | None,
    action: str,
    target: str | None = None,
    detail: dict[str, Any] | None = None,
    ip: str | None = None,
) -> None:
    """Menambah baris audit. Pemanggil yang melakukan commit."""
    db.add(
        AuditLog(
            actor_id=actor_id,
            action=action,
            target=target[:200] if target else None,
            detail=detail,
            ip=ip,
        )
    )
