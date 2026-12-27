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


def test_documents_respect_category_access(app, admin, master):  # noqa: F811
    _store(app, admin, "burekol jan 2026 123456789.csv", "setoran feb 2026 123456789.csv")
    admin.put(f"/api/users/{user_id(app, 'viewer')}/categories",
              json={"category_ids": [category_id(app, "SETORAN")]})
    viewer = login_client(app, "viewer")
    assert [d["category"] for d in viewer.get("/api/documents").json()["items"]] == ["SETORAN"]
    hidden = admin.get("/api/documents", params={"category_id": category_id(app, "BUREKOL")}).json()["items"][0]
    assert viewer.get(f"/api/documents/{hidden['id']}/download").status_code == 404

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
