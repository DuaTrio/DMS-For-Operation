import csv
import io
import zipfile

import pytest
from sqlalchemy import func, select

from app import naming
from app.classification import classify
from app.models import Document, DocumentEvent, UploadItem
from app.storage import LocalAdapter, UnsafePathError
from app.worker import run_pending
from tests.helpers import category_id, login_client, user_id

CATEGORIES = [(1, ["BUREKOL"]), (2, ["SETORAN"])]
NOKOL = {"123456789": "PT MAJU JAYA", "223344556": "PT SINAR ABADI"}
NAME = "BUREKOL_123456789_Januari 2026_PT MAJU JAYA"


# ---------- penamaan & klasifikasi (fungsi murni) ----------

def _name(**extra):
    values = dict(category="BUREKOL", month=1, year=2026, nokol="012345678", company="PT. Maju/Jaya *", ext="XLSX")
    values.update(extra)
    return naming.build_filename("{KATEGORI}_{NOKOL}_{BULAN} {TAHUN}_{PERUSAHAAN}", **values)


def test_filename_cleans_illegal_characters_and_keeps_leading_zero():
    assert _name() == "BUREKOL_012345678_Januari 2026_PT Maju Jaya.xlsx"
    assert _name(suffix=2).endswith("_PT Maju Jaya_02.xlsx")


def test_filename_is_limited_to_180_characters():
    name = _name(company="PT " + "PANJANG " * 40, suffix=3)
    assert len(name) <= 180 and "012345678" in name and name.endswith("_03.xlsx")


def test_reserved_folder_name_is_altered():
    assert naming.folder_segment("con") == "CON_X"


@pytest.mark.parametrize("filename", [
    "BUREKOL_Januari_2026_123456789.xlsx", "burekol jan 2026 123456789.xlsx",
    "BUREKOL_2026-01_123456789.csv", "BUREKOL 01-2026 123456789.pdf", "BUREKOL_202601_123456789.pdf",
    "BUREKOL Jan 12 2026 123456789.pdf",
])
def test_classification_date_formats(filename):
    r = classify(filename, filename, CATEGORIES, NOKOL)
    assert (r.category_id, r.month, r.year, r.nokol) == (1, 1, 2026, "123456789"), r.reasons


def test_classification_uses_folder_and_company_name():
    r = classify("data maret.xlsx", "SETORAN/2026/PT SINAR ABADI/data maret.xlsx", CATEGORIES, NOKOL)
    assert (r.category_id, r.month, r.year, r.nokol) == (2, 3, 2026, "223344556")


def test_classification_does_not_guess_on_conflict():
    r = classify("BUREKOL_Jan_2026_123456789.xlsx", "SETORAN/BUREKOL_Jan_2026_123456789.xlsx", CATEGORIES, NOKOL)
    assert r.category_id is None and any("bertentangan" in x for x in r.reasons)
    r = classify("BUREKOL Jan 2026 123456789 PT Sinar Abadi.xlsx", "", CATEGORIES, NOKOL)
    assert r.nokol is None


def test_classification_reports_unregistered_nokol():
    r = classify("BUREKOL_Mei_2026_999999999.xlsx", "", CATEGORIES, NOKOL)
    assert r.nokol is None and any("999999999" in x for x in r.reasons)


# ---------- storage ----------

def test_storage_rejects_traversal_and_never_overwrites(tmp_path):
    storage = LocalAdapter(tmp_path / "root")
    source = tmp_path / "a.txt"
    source.write_text("satu")
    storage.put(source, "X/a.txt")
    source.write_text("dua")
    with pytest.raises(FileExistsError):
        storage.put(source, "X/a.txt")
    storage.put(source, "X/b.txt")
    with pytest.raises(FileExistsError):
        storage.move("X/b.txt", "X/a.txt")
    assert (tmp_path / "root/X/a.txt").read_text() == "satu"
    assert sorted(p.name for p in (tmp_path / "root/X").iterdir()) == ["a.txt", "b.txt"]
    for bad in ("../x", "X/../../x", "/etc/x", "C:/x", "X\\..\\y"):
        with pytest.raises(UnsafePathError):
            storage.resolve(bad)


# ---------- alur upload ----------

@pytest.fixture
def master(admin):
    for nokol, company in NOKOL.items():
        cid = admin.post("/api/master/companies", json={"name": company}).json()["id"]
        admin.post("/api/master/nokol", json={"nokol": nokol, "company_id": cid})


def new_batch(client):
    return client.post("/api/uploads", json={}).json()["id"]


def send(client, batch, name, content=None, **form):
    content = content if content is not None else f"kolom\n{name}\n".encode()
    r = client.post(f"/api/uploads/{batch}/files", data={"relative_path": name, **form},
                    files={"file": (name.split("/")[-1], io.BytesIO(content))})
    assert r.status_code == 201, r.text
    return r.json()


def work(app):
    return run_pending(app.state.SessionLocal, app.state.storage, app.state.settings)


def count(app, model, *where):
    with app.state.SessionLocal() as db:
        return db.scalar(select(func.count()).select_from(model).where(*where))


def stored_files(app):
    root = app.state.storage.root
    return sorted(p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file())


def test_upload_preview_confirm_and_store(app, admin, master):
    batch = new_batch(admin)
    item = send(admin, batch, "burekol jan 2026 123456789.csv")
    assert item["status"] == "ready"
    assert item["proposed_filename"] == NAME + ".csv"
    assert item["target_folder"] == "BUREKOL/2026/123456789"
    assert stored_files(app)[0].startswith("_STAGING/")  # belum ke folder final

    assert admin.post(f"/api/uploads/{batch}/confirm").json()["queued"] == 1
    assert work(app) == 1
    assert stored_files(app) == [f"BUREKOL/2026/123456789/{NAME}.csv"]
    summary = admin.get(f"/api/uploads/{batch}").json()
    assert summary["counts"] == {"success": 1} and summary["stored_bytes"] > 0
    with app.state.SessionLocal() as db:
        doc = db.scalar(select(Document))
        assert doc.status == "stored" and doc.doc_code.endswith("-000001")
        assert doc.original_filename == "burekol jan 2026 123456789.csv"
    assert count(app, DocumentEvent) == 4


def test_same_name_gets_suffix_and_same_content_is_duplicate(app, admin, master):
    batch = new_batch(admin)
    first = send(admin, batch, "BUREKOL_JAN_2026_123456789.csv", b"a,1\n")
    second = send(admin, batch, "burekol januari 2026 123456789.csv", b"a,2\n")
    copy = send(admin, batch, "lain BUREKOL_JAN_2026_123456789.csv", b"a,1\n")
    assert first["proposed_filename"] == NAME + ".csv"
    assert second["proposed_filename"] == NAME + "_02.csv"
    assert copy["status"] == "duplicate"
    admin.post(f"/api/uploads/{batch}/confirm")
    assert work(app) == 2

    kept = admin.patch(f"/api/uploads/{batch}/items", json={"item_ids": [copy["id"]], "keep_duplicate": True}).json()
    assert kept["items"][0]["proposed_filename"] == NAME + "_03.csv"
    admin.post(f"/api/uploads/{batch}/confirm")
    work(app)
    assert count(app, Document) == 3


def test_incomplete_item_stays_pending_until_bulk_edit(app, admin, master):
    batch = new_batch(admin)
    a = send(admin, batch, "laporan a.csv")
    b = send(admin, batch, "laporan b.csv")
    assert a["status"] == "pending_classification"
    assert admin.post(f"/api/uploads/{batch}/confirm").json()["queued"] == 0
    r = admin.patch(f"/api/uploads/{batch}/items", json={
        "item_ids": [a["id"], b["id"]], "category_id": category_id(app, "SETORAN"),
        "month": 2, "year": 2027, "nokol": "223344556"})
    assert [i["status"] for i in r.json()["items"]] == ["ready", "ready"]
    assert r.json()["items"][1]["proposed_filename"].endswith("PT SINAR ABADI_02.csv")
    admin.post(f"/api/uploads/{batch}/confirm")
    assert work(app) == 2


def test_resending_with_same_client_ref_does_not_add_item(app, admin, master):
    batch = new_batch(admin)
    a = send(admin, batch, "x.csv", client_ref="ref-1")
    b = send(admin, batch, "x.csv", client_ref="ref-1")
    assert a["id"] == b["id"] and count(app, UploadItem) == 1


def test_invalid_files_are_rejected_without_staging(app, admin, master):
    batch = new_batch(admin)
    assert send(admin, batch, "virus.exe", b"MZ")["status"] == "invalid"
    assert send(admin, batch, "rusak.xlsx", b"bukan zip")["status"] == "invalid"
    assert send(admin, batch, "palsu.pdf", b"halo")["status"] == "invalid"
    assert send(admin, batch, "kosong.csv", b"")["status"] == "invalid"
    app.state.settings.max_file_bytes = 10
    assert send(admin, batch, "besar.csv", b"x" * 11)["status"] == "invalid"
    assert stored_files(app) == []


def test_transient_failure_retries_without_duplicates(app, admin, master, monkeypatch):
    batch = new_batch(admin)
    send(admin, batch, "BUREKOL_JAN_2026_123456789.csv", b"a,1\n")
    send(admin, batch, "SETORAN_JAN_2026_123456789.csv", b"a,2\n")
    admin.post(f"/api/uploads/{batch}/confirm")
    real_move = app.state.storage.move

    def broken(source, target):
        if target.startswith("BUREKOL"):
            raise OSError("jaringan putus")
        real_move(source, target)

    monkeypatch.setattr(app.state.storage, "move", broken)
    work(app)
    summary = admin.get(f"/api/uploads/{batch}").json()
    assert summary["counts"] == {"failed": 1, "success": 1}  # satu gagal, lainnya tetap jalan

    monkeypatch.setattr(app.state.storage, "move", real_move)
    for _ in range(2):
        admin.post(f"/api/uploads/{batch}/retry")
        work(app)
    assert admin.get(f"/api/uploads/{batch}").json()["counts"] == {"success": 2}
    assert count(app, Document) == 2 and len(stored_files(app)) == 2


def test_crash_after_move_is_recovered(app, admin, master, monkeypatch):
    batch = new_batch(admin)
    send(admin, batch, "BUREKOL_JAN_2026_123456789.csv")
    admin.post(f"/api/uploads/{batch}/confirm")
    real_move = app.state.storage.move

    def move_then_die(source, target):
        real_move(source, target)
        raise OSError("koneksi putus setelah file dipindah")

    monkeypatch.setattr(app.state.storage, "move", move_then_die)
    work(app)
    assert admin.get(f"/api/uploads/{batch}").json()["counts"] == {"success": 1}
    assert count(app, Document) == 1 and stored_files(app) == [f"BUREKOL/2026/123456789/{NAME}.csv"]


def test_foreign_file_at_target_is_not_overwritten(app, admin, master):
    batch = new_batch(admin)
    send(admin, batch, "BUREKOL_JAN_2026_123456789.csv", b"baru\n")
    admin.post(f"/api/uploads/{batch}/confirm")
    foreign = app.state.storage.root / f"BUREKOL/2026/123456789/{NAME}.csv"
    foreign.parent.mkdir(parents=True)
    foreign.write_bytes(b"lama\n")
    work(app)
    assert foreign.read_bytes() == b"lama\n"
    assert (foreign.parent / f"{NAME}_02.csv").read_bytes() == b"baru\n"


def test_parallel_batches_with_same_content_do_not_store_twice(app, admin, master):
    one, two = new_batch(admin), new_batch(admin)
    send(admin, one, "BUREKOL_JAN_2026_123456789.csv", b"sama\n")
    assert send(admin, two, "SETORAN_JAN_2026_123456789.csv", b"sama\n")["status"] == "ready"
    admin.post(f"/api/uploads/{one}/confirm")
    work(app)
    r = admin.post(f"/api/uploads/{two}/confirm").json()
    assert r["queued"] == 0 and r["counts"] == {"duplicate": 1}


def _zip(entries):
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in entries:
            archive.writestr(name, content)
    data.seek(0)
    return data


def test_zip_upload_uses_folder_names(app, admin, master):
    batch = new_batch(admin)
    data = _zip([("SETORAN/2026/maret 123456789.csv", b"a\n"), ("SETORAN/catatan.exe", b"x")])
    r = admin.post(f"/api/uploads/{batch}/zip", files={"file": ("a.zip", data)})
    assert r.status_code == 201
    assert r.json()["counts"] == {"ready": 1, "invalid": 1}


def test_zip_with_traversal_or_bomb_is_rejected(app, admin, master):
    batch = new_batch(admin)
    evil = _zip([("ok.csv", b"a\n"), ("../../jahat.csv", b"x")])
    assert admin.post(f"/api/uploads/{batch}/zip", files={"file": ("e.zip", evil)}).status_code == 422
    assert count(app, UploadItem) == 0
    bomb = _zip([("bom.csv", b"0" * (3 * 1024 * 1024))])
    r = admin.post(f"/api/uploads/{batch}/zip", files={"file": ("b.zip", bomb)})
    assert r.json()["counts"] == {"invalid": 1}


def test_operator_limits_and_batch_ownership(app, admin, master, viewer):
    op = login_client(app, "operator")
    admin.put(f"/api/users/{user_id(app, 'operator')}/categories",
              json={"category_ids": [category_id(app, "SETORAN")]})
    batch = new_batch(op)
    item = send(op, batch, "BUREKOL_JAN_2026_123456789.csv")
    assert item["status"] == "pending_classification" and "diizinkan" in item["message"]
    r = op.patch(f"/api/uploads/{batch}/items",
                 json={"item_ids": [item["id"]], "category_id": category_id(app, "BUREKOL")})
    assert r.status_code == 403
    assert viewer.post("/api/uploads", json={}).status_code == 403
    other = new_batch(admin)
    assert op.get(f"/api/uploads/{other}").status_code == 404


def test_cancel_removes_staging_only(app, admin, master):
    batch = new_batch(admin)
    send(admin, batch, "BUREKOL_JAN_2026_123456789.csv", b"a\n")
    admin.post(f"/api/uploads/{batch}/confirm")
    work(app)
    send(admin, batch, "belum jelas.csv", b"b\n")
    assert admin.post(f"/api/uploads/{batch}/cancel").status_code == 200
    assert stored_files(app) == [f"BUREKOL/2026/123456789/{NAME}.csv"]


def test_report_csv_escapes_formulas(app, admin, master):
    batch = new_batch(admin)
    send(admin, batch, "=HYPERLINK(1).csv")
    r = admin.get(f"/api/uploads/{batch}/report.csv")
    rows = list(csv.reader(io.StringIO(r.text.lstrip("\ufeff"))))
    assert ["total", "1"] in rows
    assert rows[-1][0] == "'=HYPERLINK(1).csv"


def test_label_is_added_to_system_name():
    values = dict(category="BUREKOL", month=1, year=2026, nokol="1", company="PT ABC", ext="pdf")
    template = "{KATEGORI}_{NOKOL}_{BULAN} {TAHUN}_{PERUSAHAAN}"
    base = "BUREKOL_1_Januari 2026_PT ABC"
    assert naming.build_filename(template, label="gelombang 2", **values) == f"{base}_gelombang 2.pdf"
    assert naming.build_filename(template, label="", **values) == f"{base}.pdf"
    assert naming.build_filename(template, label="../x", suffix=2, **values) == f"{base}_x_02.pdf"


def test_label_and_exclude_before_confirm(app, admin, master):
    batch = admin.post("/api/uploads", json={"source": "files"}).json()["id"]
    name = "BUREKOL_Januari_2026_123456789.csv"
    first, copy = (admin.post(f"/api/uploads/{batch}/files", files={"file": (n, b"a,b\n")}).json()
                   for n in (name, "salinan " + name))
    assert copy["status"] == "duplicate"

    def patch(item, **body):
        return admin.patch(f"/api/uploads/{batch}/items", json={"item_ids": [item["id"]], **body}).json()

    def statuses():
        return [i["status"] for i in admin.get(f"/api/uploads/{batch}/items").json()["items"]]

    patch(first, excluded=True)
    assert statuses() == ["skipped", "ready"]  # salinan bukan duplikat lagi
    patch(first, excluded=False)
    assert statuses() == ["ready", "duplicate"]
    item = patch(first, label="gelombang 2")["items"][0]
    assert item["proposed_filename"] == f"{NAME}_gelombang 2.csv"
    assert patch(first, label="")["items"][0]["proposed_filename"] == f"{NAME}.csv"
    patch(first, excluded=True)
    patch(copy, excluded=True)
    assert admin.post(f"/api/uploads/{batch}/confirm").json()["queued"] == 0
