import io

from openpyxl import load_workbook


def _nokol(admin, nokol="92", name="PT LAMA"):
    cid = admin.post("/api/master/companies", json={"name": name}).json()["id"]
    assert admin.post("/api/master/nokol", json={"nokol": nokol, "company_id": cid}).status_code == 201
    return cid


def _upload(client, filename):
    batch = client.post("/api/uploads", json={"source": "files"}).json()["id"]
    return batch, client.post(f"/api/uploads/{batch}/files",
                              files={"file": (filename, io.BytesIO(b"a,b\n1,2\n"), "text/csv")}).json()


def test_inactive_nokol_is_blocked_for_new_uploads(admin):
    _nokol(admin)
    assert admin.patch("/api/master/nokol/92", json={"is_active": False}).status_code == 200
    assert admin.get("/api/master/nokol", params={"active_only": True}).json()["items"] == []
    assert admin.get("/api/master/nokol").json()["items"][0]["is_active"] is False

    batch, item = _upload(admin, "SETORAN_Juni_2026_92.csv")
    assert item["status"] == "pending_classification"
    assert item["message"] == "NOKOL 92 nonaktif"
    r = admin.patch(f"/api/uploads/{batch}/items", json={"item_ids": [item["id"]], "nokol": "92"})
    assert r.status_code == 422

    admin.patch("/api/master/nokol/92", json={"is_active": True})
    assert _upload(admin, "SETORAN_Juli_2026_92.csv")[1]["status"] != "pending_classification"


def test_only_admin_changes_status(admin, operator, viewer):
    _nokol(admin)
    for client in (operator, viewer):
        assert client.patch("/api/master/nokol/92", json={"is_active": False}).status_code == 403


def test_rename_company(admin, operator, viewer):
    cid = _nokol(admin)
    _nokol(admin, "93", "PT LAIN")
    assert viewer.patch(f"/api/master/companies/{cid}", json={"name": "PT X"}).status_code == 403
    assert operator.patch(f"/api/master/companies/{cid}", json={"name": "pt lain"}).status_code == 409
    assert operator.patch(f"/api/master/companies/{cid}", json={"name": "pt  baru"}).json()["name"] == "PT BARU"


def test_export_keeps_leading_zero_and_text(admin, viewer):
    _nokol(admin, "007", "=1+1")
    assert viewer.get("/api/master/nokol/export").status_code == 403
    r = admin.get("/api/master/nokol/export")
    assert r.status_code == 200
    sheet = load_workbook(io.BytesIO(r.content)).active
    assert [c.value for c in sheet[2]] == ["007", "=1+1", "Aktif"]
    assert sheet["B2"].data_type == "s"
