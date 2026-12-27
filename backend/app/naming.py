"""Penamaan file dan folder. Fungsi murni, tanpa I/O (lihat docs/03-struktur-folder.md)."""

import re

MONTHS = (
    "JANUARI", "FEBRUARI", "MARET", "APRIL", "MEI", "JUNI",
    "JULI", "AGUSTUS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DESEMBER",
)
_ILLEGAL = re.compile(r'[\\/:*?"<>|\x00-\x1f\x7f\s_]+')
_RESERVED = {"CON", "PRN", "AUX", "NUL", *(f"COM{i}" for i in range(1, 10)), *(f"LPT{i}" for i in range(1, 10))}


def clean(value: str) -> str:
    return _ILLEGAL.sub("_", value.upper().replace(".", "")).strip("_")


def name_part(value: str) -> str:
    """Bagian nama file: spasi antar kata dipertahankan; "_" hanya dipakai sebagai pemisah bagian."""
    return " ".join(_ILLEGAL.sub(" ", value.replace(".", "")).split())


def folder_segment(value: str, max_len: int = 80) -> str:
    segment = clean(value)[:max_len].strip("_") or "TANPA_NAMA"
    return f"{segment}_X" if segment in _RESERVED else segment


def build_folder(template: str, *, category: str, month: int, year: int, nokol: str, company: str) -> str:
    values = {
        "KATEGORI": category, "BULAN": MONTHS[month - 1], "TAHUN": str(year),
        "NOKOL": nokol, "PERUSAHAAN": company,
    }
    parts = [p for p in template.split("/") if p]
    return "/".join(folder_segment(p.format_map(values)) for p in parts)


def build_filename(
    template: str, *, category: str, month: int, year: int, nokol: str, company: str,
    ext: str, label: str = "", suffix: int = 1, max_len: int = 180,
) -> str:
    company_part = name_part(company) or "TANPA NAMA"
    extra = name_part(label)[:60].strip()
    tail = (f"_{extra}" if extra else "") + (f"_{suffix:02d}" if suffix > 1 else "") + f".{ext.lower()}"

    def render(name: str) -> str:
        return template.format_map({
            "KATEGORI": name_part(category), "BULAN": MONTHS[month - 1].title(), "TAHUN": str(year),
            "NOKOL": nokol, "PERUSAHAAN": name,
        })

    base = render(company_part)
    overflow = len(base) + len(tail) - max_len
    if overflow > 0:
        # Yang dipotong nama perusahaan; NOKOL dan periode harus tetap utuh.
        base = render(company_part[: max(len(company_part) - overflow, 1)].rstrip())
    return base[: max_len - len(tail)].rstrip(" _") + tail
