import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.models import Category, User
from app.security import hash_password

from tests.helpers import PASSWORD, login_client


@pytest.fixture
def app(tmp_path):
    settings = Settings(
        database_url="sqlite://", cookie_secure=False, max_failed_logins=3, lockout_minutes=15,
        storage_root=str(tmp_path / "storage"), embedded_worker=False, retry_backoff_seconds=0,
    )
    application = create_app(settings)
    SessionLocal = application.state.SessionLocal
    with SessionLocal() as db:
        db.add_all(
            [
                User(username="admin", full_name="Admin", password_hash=hash_password(PASSWORD), role="admin"),
                User(username="operator", full_name="Operator", password_hash=hash_password(PASSWORD), role="operator"),
                User(username="viewer", full_name="Viewer", password_hash=hash_password(PASSWORD), role="viewer"),
            ]
        )
        db.add_all(
            [
                Category(code="BUREKOL", name="Burekol", keywords=["BUREKOL"], is_active=True),
                Category(code="SETORAN", name="Setoran", keywords=["SETORAN"], is_active=True),
            ]
        )
        db.commit()
    return application


@pytest.fixture
def admin(app):
    return login_client(app, "admin")


@pytest.fixture
def operator(app):
    return login_client(app, "operator")


@pytest.fixture
def viewer(app):
    return login_client(app, "viewer")
