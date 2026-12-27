from fastapi.testclient import TestClient
from sqlalchemy import select

from app.models import Category, User

PASSWORD = "Kata-sandi-uji-123"


def login_client(app, username: str, password: str = PASSWORD) -> TestClient:
    client = TestClient(app)
    r = client.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return client


def category_id(app, code: str) -> int:
    with app.state.SessionLocal() as db:
        return db.scalar(select(Category.id).where(Category.code == code))


def user_id(app, username: str) -> int:
    with app.state.SessionLocal() as db:
        return db.scalar(select(User.id).where(User.username == username))
