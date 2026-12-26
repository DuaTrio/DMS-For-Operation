"""Validasi integritas berdasarkan isi file, bukan hanya ekstensinya."""

import zipfile
from pathlib import Path

_OFFICE_MEMBER = {"xlsx": "xl/", "docx": "word/"}
_MAX_OFFICE_UNPACKED = 500 * 1024 * 1024


def integrity_problem(path: Path, ext: str) -> str | None:
    with open(path, "rb") as handle:
        head = handle.read(64 * 1024)
    if not head:
        return "File kosong"
    if ext == "pdf" and not head.startswith(b"%PDF-"):
        return "Isi file bukan PDF"
    if ext == "xls" and not head.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        return "Isi file bukan Excel (.xls)"
    if ext == "csv" and b"\x00" in head and not head.startswith((b"\xff\xfe", b"\xfe\xff")):
        return "Isi file bukan teks CSV"
    if ext in _OFFICE_MEMBER:
        try:
            with zipfile.ZipFile(path) as archive:
                if not any(n.startswith(_OFFICE_MEMBER[ext]) for n in archive.namelist()):
                    return f"Isi file bukan dokumen .{ext}"
                if sum(i.file_size for i in archive.infolist()) > _MAX_OFFICE_UNPACKED:
                    return "Isi file terlalu besar setelah diekstrak"
                if archive.testzip() is not None:
                    return "File rusak"
        except (zipfile.BadZipFile, RuntimeError, NotImplementedError, OSError, EOFError, ValueError):
            return "File rusak atau terenkripsi"
    return None
