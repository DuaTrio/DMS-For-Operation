"""Perintah administrasi. Contoh: python -m app.cli create-admin --username 0000"""

import argparse
import getpass
import re
import logging
import sys
import threading

from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from .config import Settings
from .db import add_missing_columns, make_engine
from .models import Base, User
from .security import hash_password, password_problem
from .storage import LocalAdapter
from .worker import run_forever


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="app.cli")
    sub = parser.add_subparsers(dest="cmd", required=True)
    ca = sub.add_parser("create-admin", help="Membuat akun administrator pertama")
    ca.add_argument("--username", required=True)
    ca.add_argument("--full-name", default="Administrator")
    sub.add_parser("worker", help="Menjalankan worker upload di proses terpisah")
    args = parser.parse_args(argv)

    settings = Settings()
    engine = make_engine(settings.database_url)
    Base.metadata.create_all(engine)
    add_missing_columns(engine)
    Session = sessionmaker(bind=engine)

    if args.cmd == "worker":
        logging.basicConfig(level=logging.INFO)
        print("Worker berjalan. Ctrl+C untuk berhenti.")
        try:
            run_forever(sessionmaker(bind=engine, expire_on_commit=False),
                        LocalAdapter(settings.storage_root), settings, threading.Event())
        except KeyboardInterrupt:
            pass
        return 0

    username = args.username.strip()
    if not re.fullmatch(r"[0-9]{3,64}", username):
        print("NPP harus angka, minimal 3 digit.")
        return 1
    password = getpass.getpass("Password: ")
    if getpass.getpass("Ulangi password: ") != password:
        print("Password tidak sama.", file=sys.stderr)
        return 1
    problem = password_problem(password)
    if problem:
        print(problem, file=sys.stderr)
        return 1

    with Session() as db:
        if db.scalar(select(User).where(User.username == username)):
            print("Username sudah ada.", file=sys.stderr)
            return 1
        db.add(User(username=username, full_name=args.full_name, password_hash=hash_password(password), role="admin"))
        db.commit()
    print(f"Administrator '{username}' dibuat.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
