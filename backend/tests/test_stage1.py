import io

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.models import AuditLog, AuthSession, CollectiveNumber, User
from app.security import hash_password, password_problem
from tests.helpers import PASSWORD, category_id, login_client, user_id


# ---------- autentikasi ----------

def test_login_sets_httponly_cookie_and_returns_no_hash(app):
    client = TestClient(app)
    r = client.post("/api/auth/login", json={"username": "admin", "password": PASSWORD})
    assert r.status_code == 200
    assert r.json()["user"]["role"] == "admin"
    assert "password" not in r.text and "hash" not in r.text
    cookie_header = r.headers["set-cookie"].lower()
    assert "httponly" in cookie_header and "samesite=strict" in cookie_header


def test_wrong_password_and_unknown_user_return_same_message(app):
    client = TestClient(app)
    a = client.post("/api/auth/login", json={"username": "admin", "password": "salah-salah-salah"})
    b = client.post("/api/auth/login", json={"username": "tidakada", "password": "salah-salah-salah"})
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


def test_lockout_after_repeated_failures(app):
    client = TestClient(app)
    for _ in range(3):
        client.post("/api/auth/login", json={"username": "viewer", "password": "salah-salah-salah"})
    r = client.post("/api/auth/login", json={"username": "viewer", "password": PASSWORD})
    assert r.status_code == 423


def test_logout_invalidates_session(app):
    client = login_client(app, "operator")
    assert client.get("/api/auth/me").status_code == 200
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_protected_endpoint_requires_login(app):
    assert TestClient(app).get("/api/categories").status_code == 401


def test_deactivating_user_revokes_sessions(app, admin):
    op = login_client(app, "operator")
    assert op.get("/api/auth/me").status_code == 200
    r = admin.patch(f"/api/users/{user_id(app, 'operator')}", json={"is_active": False})
    assert r.status_code == 200
    assert op.get("/api/auth/me").status_code == 401


def test_duplicate_npp_names_the_owner(admin):
    body = {"username": "9123", "full_name": "Fikri", "password": "Rahasia#123", "role": "operator"}
    assert admin.post("/api/users", json=body).status_code == 201
    dup = admin.post("/api/users", json={**body, "full_name": "Orang Lain"})
    assert dup.status_code == 409
    assert dup.json()["detail"] == "NPP 9123 sudah dipakai oleh Fikri"


# ---------- RBAC & kategori ----------

def test_viewer_and_operator_cannot_create_category(app, viewer, operator):
    body = {"code": "MAINTENANCE", "name": "Maintenance"}
    assert viewer.post("/api/categories", json=body).status_code == 403
    assert operator.post("/api/categories", json=body).status_code == 403


def test_admin_adds_category_and_code_is_normalized(app, admin):
    r = admin.post("/api/categories", json={"code": "maintenance tahunan", "name": "Maintenance"})
    assert r.status_code == 201
    assert r.json()["code"] == "MAINTENANCE_TAHUNAN"
    dup = admin.post("/api/categories", json={"code": "MAINTENANCE TAHUNAN", "name": "x"})
    assert dup.status_code == 409


def test_category_code_rejects_illegal_characters(admin):
    r = admin.post("/api/categories", json={"code": "BU/REKOL*", "name": "x"})
    assert r.status_code == 422


def test_every_role_sees_all_active_categories(app, admin, operator, viewer):
    for client in (operator, viewer):
        assert [c["code"] for c in client.get("/api/categories").json()] == ["BUREKOL", "SETORAN"]
    admin.patch(f"/api/categories/{category_id(app, 'BUREKOL')}", json={"is_active": False})
    assert [c["code"] for c in operator.get("/api/categories").json()] == ["SETORAN"]
    assert any(c["code"] == "BUREKOL" for c in admin.get("/api/categories").json())


def test_cannot_remove_last_active_admin(app, admin):
    r = admin.patch(f"/api/users/{user_id(app, 'admin')}", json={"role": "viewer"})
    assert r.status_code == 400  # tidak bisa menurunkan akun sendiri


def test_last_admin_protected_even_from_other_admin(app, admin):
    # Buat admin kedua, lalu nonaktifkan admin pertama (oleh admin kedua) -> sah.
    admin.post("/api/users", json={"username": "20001", "full_name": "Admin Dua", "password": PASSWORD, "role": "admin"})
    admin2 = login_client(app, "20001")
    assert admin2.patch(f"/api/users/{user_id(app, 'admin')}", json={"is_active": False}).status_code == 200
    # Sekarang admin2 adalah satu-satunya admin aktif; ia tidak bisa menonaktifkan dirinya.
    assert admin2.patch(f"/api/users/{user_id(app, '20001')}", json={"is_active": False}).status_code == 400


def test_password_policy_enforced_on_user_creation(admin):
    r = admin.post("/api/users", json={"username": "20002", "full_name": "Baru", "password": "pendek", "role": "viewer"})
    assert r.status_code == 422


def test_password_not_stored_in_plaintext(app, admin):
    admin.post("/api/users", json={"username": "20002", "full_name": "Baru", "password": "Kata-sandi-panjang-1", "role": "viewer"})
    with app.state.SessionLocal() as db:
        u = db.scalar(select(User).where(User.username == "20002"))
        assert u.password_hash.startswith("$argon2id$")
        assert "Kata-sandi-panjang-1" not in u.password_hash


# ---------- master NOKOL ----------

def _company(admin, name="PT MAJU JAYA"):
    return admin.post("/api/master/companies", json={"name": name}).json()["id"]


def test_nokol_keeps_leading_zero(app, admin):
    cid = _company(admin)
    assert admin.post("/api/master/nokol", json={"nokol": "012345678", "company_id": cid}).status_code == 201
    r = admin.get("/api/master/nokol", params={"q": "0123"})
    assert r.json()["items"][0]["nokol"] == "012345678"


def test_nokol_rejects_non_digits_and_bad_length(admin):
    cid = _company(admin)
    assert admin.post("/api/master/nokol", json={"nokol": "12-3456", "company_id": cid}).status_code == 422
    assert admin.post("/api/master/nokol", json={"nokol": "", "company_id": cid}).status_code == 422
    assert admin.post("/api/master/nokol", json={"nokol": "1" * 16, "company_id": cid}).status_code == 422


def test_nokol_accepts_single_digit(admin):
    cid = admin.post("/api/master/companies", json={"name": "PT SATU"}).json()["id"]
    assert admin.post("/api/master/nokol", json={"nokol": "7", "company_id": cid}).status_code == 201


def test_password_rules():
    assert password_problem("Abcde1!x") is None
    for bad in ("Ab1!xyz", "abcde1!x", "ABCDE1!X", "Abcdefg!", "Abcdefg1", "Abcdef 1"):
        assert password_problem(bad), bad


def test_nokol_duplicate_rejected(admin):
    cid = _company(admin)
    admin.post("/api/master/nokol", json={"nokol": "123456789", "company_id": cid})
    assert admin.post("/api/master/nokol", json={"nokol": "123456789", "company_id": cid}).status_code == 409


def test_one_company_can_have_many_nokol(admin):
    cid = _company(admin)
    admin.post("/api/master/nokol", json={"nokol": "111111", "company_id": cid})
    admin.post("/api/master/nokol", json={"nokol": "222222", "company_id": cid})
    companies = admin.get("/api/master/companies").json()["items"]
    assert companies[0]["nokol"] == ["111111", "222222"]


def test_viewer_cannot_write_master_but_operator_can(admin, operator, viewer):
    cid = _company(admin)
    assert operator.get("/api/master/companies").status_code == 200
    assert viewer.post("/api/master/nokol", json={"nokol": "333333", "company_id": cid}).status_code == 403
    assert operator.post("/api/master/nokol", json={"nokol": "333333", "company_id": cid}).status_code == 201


def test_nokol_search_by_prefix_returns_company(admin):
    cid = _company(admin)
    admin.post("/api/master/nokol", json={"nokol": "123456789", "company_id": cid})
    items = admin.get("/api/master/nokol", params={"q": "123456789"}).json()["items"]
    assert items == [{"nokol": "123456789", "company_id": cid, "company_name": "PT MAJU JAYA", "is_active": True}]


def test_csv_import_reports_bad_rows_and_keeps_good_ones(admin):
    csv_text = (
        "nokol,company\n"
        "123456789,PT MAJU JAYA\n"
        "12ab,PT SALAH\n"
        "223344556,  pt   sinar  abadi \n"
        "123456789,PT MAJU JAYA\n"
        "334455667,\n"
    )
    r = admin.post(
        "/api/master/nokol/import",
        files={"file": ("nokol.csv", io.BytesIO(csv_text.encode("utf-8")), "text/csv")},
    )
    body = r.json()
    assert r.status_code == 200
    assert body["created_nokol"] == 2
    assert body["created_companies"] == 2
    assert body["skipped_existing"] == 1
    assert body["error_count"] == 2
    assert {e["line"] for e in body["errors"]} == {3, 6}
    names = {c["name"] for c in admin.get("/api/master/companies").json()["items"]}
    assert names == {"PT MAJU JAYA", "PT SINAR ABADI"}


def test_csv_import_requires_headers(admin):
    r = admin.post("/api/master/nokol/import", files={"file": ("x.csv", io.BytesIO(b"a,b\n1,2\n"), "text/csv")})
    assert r.status_code == 422


def test_csv_import_rejects_oversize_file(app):
    from app.config import Settings

    small = TestClient(app)
    app.state.settings.max_import_bytes = 50
    login = small.post("/api/auth/login", json={"username": "admin", "password": PASSWORD})
    assert login.status_code == 200
    big = b"nokol,company\n" + b"123456789,PT X\n" * 10
    r = small.post("/api/master/nokol/import", files={"file": ("big.csv", io.BytesIO(big), "text/csv")})
    assert r.status_code == 413
    app.state.settings.max_import_bytes = 5 * 1024 * 1024


# ---------- audit ----------

def test_sensitive_actions_are_audited(app, admin):
    TestClient(app).post("/api/auth/login", json={"username": "viewer", "password": "salah-salah-salah"})
    admin.post("/api/categories", json={"code": "SPLIT", "name": "Split"})
    admin.post("/api/master/companies", json={"name": "PT AUDIT"})
    with app.state.SessionLocal() as db:
        actions = set(db.scalars(select(AuditLog.action)))
    assert {"login_failed", "login_success", "category_created", "company_created"} <= actions


def test_audit_log_does_not_contain_passwords(app, admin):
    admin.post("/api/users", json={"username": "20003", "full_name": "R", "password": "Kata-sandi-rahasia-9", "role": "viewer"})
    with app.state.SessionLocal() as db:
        blob = " ".join(str(row.detail) for row in db.scalars(select(AuditLog)))
    assert "Kata-sandi-rahasia-9" not in blob


def test_delete_user_keeps_history(app, admin):
    def add(npp):
        return admin.post("/api/users", json={"username": npp, "full_name": npp, "password": PASSWORD, "role": "viewer"})

    assert add("abc").status_code == 422
    unused, used = add("30001").json()["id"], add("30002").json()["id"]
    login_client(app, "30002")
    assert admin.delete(f"/api/users/{unused}").status_code == 200
    assert admin.delete(f"/api/users/{used}").status_code == 200
    with app.state.SessionLocal() as db:
        assert db.get(User, unused) is None and db.get(User, used).deleted_at is not None
    assert not {unused, used} & {u["id"] for u in admin.get("/api/users").json()}
    assert admin.delete(f"/api/users/{used}").status_code == 404
    assert admin.delete(f"/api/users/{user_id(app, 'admin')}").status_code == 400
    assert add("30002").status_code == 201
