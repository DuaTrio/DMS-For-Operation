from tests.helpers import category_id, login_client, user_id
from tests.test_stage2 import NAME, count, master, new_batch, send, work  # noqa: F401

from app.models import AuditLog, DocumentEvent


def _store(app, admin, *names):
    batch = new_batch(admin)
    for name in names:
        assert send(admin, batch, name)["status"] == "ready"
    admin.post(f"/api/uploads/{batch}/confirm")
    work(app)


def test_search_filter_and_download(app, admin, master):  # noqa: F811
    _store(app, admin, "burekol jan 2026 123456789.csv", "setoran feb 2026 123456789.csv")
    assert admin.get("/api/documents").json()["total"] == 2
    found = admin.get("/api/documents", params={"q": "maju", "month": 1, "nokol": "123456789",
                                                "category_id": category_id(app, "BUREKOL")}).json()["items"]
    assert [d["filename"] for d in found] == [NAME + ".csv"]
    assert admin.get("/api/documents", params={"nokol": "12345"}).json()["total"] == 0  # persis
    assert admin.get("/api/documents", params={"q": "%"}).json()["total"] == 0

    response = admin.get(f"/api/documents/{found[0]['id']}/download")
    assert response.status_code == 200 and response.content.startswith(b"kolom")
    assert "attachment" in response.headers["content-disposition"]
    assert count(app, DocumentEvent, DocumentEvent.action == "downloaded") == 1
    assert count(app, AuditLog, AuditLog.action == "document_downloaded") == 1


def test_every_role_sees_all_documents(app, admin, viewer, master):  # noqa: F811
    _store(app, admin, "burekol jan 2026 123456789.csv", "setoran feb 2026 123456789.csv")
    items = viewer.get("/api/documents").json()["items"]
    assert sorted(d["category"] for d in items) == ["BUREKOL", "SETORAN"]
    assert viewer.get(f"/api/documents/{items[0]['id']}/download").status_code == 200

    from fastapi.testclient import TestClient
    assert TestClient(app).get("/api/documents").status_code == 401


def test_typeahead_matches_every_word_and_nokol_prefix(app, admin, master):  # noqa: F811
    _store(app, admin, "burekol jan 2026 123456789.csv", "setoran feb 2026 123456789.csv")

    def total(q):
        return admin.get("/api/documents", params={"q": q}).json()["total"]

    assert total("12") == 2 and total("23") == 0 and total("2026") == 2
    assert total("maju setoran") == 1 and total("maju 1234 februari") == 1 and total("maju split") == 0


def test_sort_and_upload_date_range(app, admin, master):  # noqa: F811
    _store(app, admin, "setoran feb 2026 123456789.csv", "burekol des 2025 123456789.csv")

    def names(**params):
        return [d["filename"].split("_")[0] for d in admin.get("/api/documents", params=params).json()["items"]]

    assert names(sort="category") == ["BUREKOL", "SETORAN"]
    assert names(sort="category", order="desc") == ["SETORAN", "BUREKOL"]
    assert names(sort="period") == ["BUREKOL", "SETORAN"]  # menurut waktu, bukan abjad bulan
    assert admin.get("/api/documents", params={"sort": "sha256"}).status_code == 422
    assert len(names(uploaded_from="2000-01-01T00:00:00+07:00")) == 2
    assert names(uploaded_before="2000-01-01T00:00:00+07:00") == []


def test_nokol_suggestions_put_exact_match_first(admin):
    for nokol in ("12", "20", "2"):
        cid = admin.post("/api/master/companies", json={"name": f"PT {nokol}"}).json()["id"]
        admin.post("/api/master/nokol", json={"nokol": nokol, "company_id": cid})

    def order(q):
        return [i["nokol"] for i in admin.get("/api/master/nokol", params={"q": q}).json()["items"]]

    assert order("2") == ["2", "12", "20"] and order("") == ["2", "12", "20"]


def test_upload_history_is_per_operator(app, admin, operator, viewer, master):  # noqa: F811
    _store(app, admin, "burekol jan 2026 123456789.csv")

    def total(client):
        return client.get("/api/documents", params={"history": True}).json()["total"]

    assert total(admin) == 1 and total(operator) == 0
    assert viewer.get("/api/documents", params={"history": True}).status_code == 403


def test_rename_and_delete_document(app, admin, operator, viewer, master):  # noqa: F811
    _store(app, admin, "burekol jan 2026 123456789.csv")
    storage = app.state.storage
    doc = admin.get("/api/documents").json()["items"][0]
    url = f"/api/documents/{doc['id']}"
    body = {"category_id": category_id(app, "SETORAN"), "month": 3, "year": 2025, "nokol": "123456789", "label": "revisi"}

    assert viewer.patch(url, json=body).status_code == 403
    assert operator.patch(url, json=body).status_code == 403  # bukan unggahannya
    assert operator.delete(url).status_code == 403
    assert admin.patch(url, json={**body, "nokol": "999"}).status_code == 422

    name = admin.patch(url, json=body).json()["filename"]
    assert name.startswith("SETORAN_123456789_Maret 2025_") and name.endswith("_revisi.csv")
    assert storage.exists(f"SETORAN/2025/123456789/{name}")
    assert admin.patch(url, json={**body, "label": "REVISI"}).json()["filename"].endswith("_REVISI.csv")
    assert admin.get(f"{url}/download").status_code == 200

    assert admin.delete(url).status_code == 200
    assert admin.get("/api/documents").json()["total"] == 0 and admin.get(f"{url}/download").status_code == 404
    kept = list((storage.root / "_TERHAPUS" / doc["id"]).iterdir())
    assert len(kept) == 1 and kept[0].read_bytes()
    assert admin.delete(url).status_code == 404


def test_uploader_npp_only_when_real(app, admin, master):  # noqa: F811
    """NPP berasal dari akun; akun lama tanpa NPP dikirim null, dan NPP akun terhapus tetap utuh."""
    from tests.helpers import PASSWORD

    ids = {}
    for npp, file in (("20418", "burekol jan 2026 123456789.csv"), ("999", "setoran feb 2026 123456789.csv")):
        ids[npp] = admin.post("/api/users", json={
            "username": npp, "full_name": f"Petugas {npp}", "password": PASSWORD, "role": "operator"}).json()["id"]
        client = login_client(app, npp)
        batch = new_batch(client)
        assert send(client, batch, file)["status"] == "ready"
        client.post(f"/api/uploads/{batch}/confirm")
        work(app)
    _store(app, admin, "setoran mar 2026 123456789.csv")  # akun "admin" tidak punya NPP

    def rows(**params):
        return [(d["uploaded_by"], d["uploaded_by_npp"]) for d in
                admin.get("/api/documents", params=params).json()["items"]]

    assert dict(rows()) == {"Petugas 20418": "20418", "Petugas 999": "999", "Admin": None}
    assert admin.delete(f"/api/users/{ids['999']}").status_code == 200
    assert dict(rows())["Petugas 999"] == "999"
    assert [npp for _, npp in rows(sort="npp") if npp] == ["999", "20418"]
