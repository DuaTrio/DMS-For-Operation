"""Mengisi data contoh (kategori, perusahaan, NOKOL, akun uji) ke database pengembangan.

Hanya menambah yang belum ada; data lain tidak diubah. Jalankan dari folder backend:
    .\\.venv\\Scripts\\python ..\\simulasi\\isi_data_contoh.py
"""

import secrets
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "backend"))

from sqlalchemy import select  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.audit import record  # noqa: E402
from app.config import Settings  # noqa: E402
from app.db import make_engine  # noqa: E402
from app.models import Category, CollectiveNumber, Company, User, UserCategoryAccess  # noqa: E402
from app.security import hash_password  # noqa: E402

CATEGORIES = [("BUREKOL", "Buka Rekening Kolektif"), ("MAINTENANCE", "Maintenance"),
              ("SETORAN", "Setoran"), ("SPLIT", "Split")]
NOKOLS = [("100200301", "PT SINAR ABADI"), ("100200302", "PT MAJU BERSAMA"),
          ("100200303", "PT CAHAYA NUSANTARA"), ("100200304", "KOPERASI KARYA SEJAHTERA")]
ACCOUNTS = [("uji_operator", "Operator Uji", "operator", ["SETORAN", "BUREKOL"]),
            ("uji_viewer", "Viewer Uji", "viewer", ["SETORAN"])]


def main(accounts_file: Path = HERE / "AKUN_UJI.txt") -> None:
    engine = make_engine(Settings().database_url)
    with Session(engine) as db:
        added = []
        for code, name in CATEGORIES:
            if not db.scalar(select(Category).where(Category.code == code)):
                db.add(Category(code=code, name=name, keywords=[]))
                added.append(code)
        for nokol, company_name in NOKOLS:
            if db.scalar(select(CollectiveNumber).where(CollectiveNumber.nokol == nokol)):
                continue
            company = db.scalar(select(Company).where(Company.name == company_name))
            if not company:
                company = Company(name=company_name)
                db.add(company)
                db.flush()
            db.add(CollectiveNumber(nokol=nokol, company_id=company.id))
            added.append(nokol)
        db.flush()

        logins = []
        for username, full_name, role, codes in ACCOUNTS:
            if db.scalar(select(User).where(User.username == username)):
                continue
            password = secrets.token_urlsafe(12)
            user = User(username=username, full_name=full_name, role=role, password_hash=hash_password(password))
            db.add(user)
            db.flush()
            for category in db.scalars(select(Category).where(Category.code.in_(codes))):
                db.add(UserCategoryAccess(user_id=user.id, category_id=category.id))
            logins.append(f"{role:9} username: {username}   password: {password}")
            added.append(username)

        if added:
            record(db, actor_id=None, action="sample_data_seeded", target="simulasi", detail={"added": added})
        db.commit()

    if logins:
        with open(accounts_file, "a", encoding="utf-8") as handle:
            handle.write("Akun uji lokal. Hapus atau nonaktifkan sebelum dipakai sungguhan.\n" + "\n".join(logins) + "\n")
    print("Ditambahkan:", ", ".join(added) or "tidak ada (sudah lengkap)")


if __name__ == "__main__":
    main()
