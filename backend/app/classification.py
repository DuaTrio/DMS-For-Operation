"""Klasifikasi dari nama file dan folder asal (lihat docs/04-klasifikasi.md).

Bila dua petunjuk bertentangan, nilainya tidak ditebak: field dikosongkan dan alasannya dicatat.
Pembacaan isi dokumen belum diimplementasi.
"""

import re
from collections.abc import Iterable
from dataclasses import dataclass, field
from pathlib import PurePosixPath

from .naming import clean

_ALIASES = (
    ("JANUARI", "JAN", "JANUARY"), ("FEBRUARI", "FEB", "FEBRUARY"), ("MARET", "MAR", "MARCH"),
    ("APRIL", "APR"), ("MEI", "MAY"), ("JUNI", "JUN", "JUNE"), ("JULI", "JUL", "JULY"),
    ("AGUSTUS", "AGU", "AGS", "AUG", "AUGUST"), ("SEPTEMBER", "SEP", "SEPT"),
    ("OKTOBER", "OKT", "OCT", "OCTOBER"), ("NOVEMBER", "NOV"), ("DESEMBER", "DES", "DEC", "DECEMBER"),
)
_MONTH_WORDS = {alias: i for i, group in enumerate(_ALIASES, start=1) for alias in group}
# Angka yang lebih pendek dari ini tidak dilaporkan sebagai "NOKOL belum terdaftar": biasanya tanggal atau nomor urut.
# NOKOL pendek yang sudah terdaftar tetap dikenali.
_UNKNOWN_HINT_MIN = 6
_YEAR_MONTH = re.compile(r"(?<!\d)(20\d\d)[-_ .]?(0[1-9]|1[0-2])(?!\d)")
_MONTH_YEAR = re.compile(r"(?<!\d)(0[1-9]|1[0-2])[-_ .](20\d\d)(?!\d)")


@dataclass
class Classification:
    category_id: int | None = None
    month: int | None = None
    year: int | None = None
    nokol: str | None = None
    reasons: list[str] = field(default_factory=list)


def _tokens(text: str) -> list[str]:
    return [t for t in re.split(r"[^A-Z0-9]+", text.upper()) if t]


def _contains(tokens: list[str], needle: list[str]) -> bool:
    n = len(needle)
    return n > 0 and any(tokens[i : i + n] == needle for i in range(len(tokens) - n + 1))


def classify(
    filename: str,
    relative_path: str,
    categories: Iterable[tuple[int, list[str]]],
    nokol_companies: dict[str, str],
    nokol_min_len: int = 1,
    nokol_max_len: int = 15,
) -> Classification:
    categories = list(categories)
    folders = PurePosixPath(relative_path.replace("\\", "/")).parts[:-1] if relative_path else ()
    sources = [filename.rsplit(".", 1)[0], *folders]
    companies = {name: _tokens(clean(name)) for name in set(nokol_companies.values())}

    found_categories: set[int] = set()
    months: set[int] = set()
    years: set[int] = set()
    nokols: set[str] = set()
    mentioned: set[str] = set()
    unknown: set[str] = set()

    for source in sources:
        text = source.upper()
        tokens = _tokens(text)
        for category_id, keywords in categories:
            if any(_contains(tokens, _tokens(k)) for k in keywords):
                found_categories.add(category_id)

        month_words = {_MONTH_WORDS[t] for t in tokens if t in _MONTH_WORDS}
        date_like: set[str] = set()
        if month_words:
            months |= month_words
        else:
            for pattern, year_group, month_group in ((_YEAR_MONTH, 1, 2), (_MONTH_YEAR, 2, 1)):
                for match in pattern.finditer(text):
                    if match.group(0) in nokol_companies:
                        continue
                    months.add(int(match.group(month_group)))
                    years.add(int(match.group(year_group)))
                    date_like.add(match.group(0))

        for token in tokens:
            if token in nokol_companies:
                nokols.add(token)
            elif re.fullmatch(r"20\d\d", token):
                years.add(int(token))
            elif token.isdigit() and max(nokol_min_len, _UNKNOWN_HINT_MIN) <= len(token) <= nokol_max_len and token not in date_like:
                unknown.add(token)

        mentioned |= {name for name, needle in companies.items() if _contains(tokens, needle)}

    result = Classification()

    def pick(values: set, label: str):
        if len(values) == 1:
            return next(iter(values))
        result.reasons.append(f"{label} bertentangan" if values else f"{label} tidak terdeteksi")
        return None

    result.category_id = pick(found_categories, "Jenis dokumen")
    result.month = pick(months, "Bulan")
    result.year = pick(years, "Tahun")

    if not nokols and len(mentioned) == 1:
        owned = [n for n, c in nokol_companies.items() if c in mentioned]
        if len(owned) == 1:
            nokols = {owned[0]}
    result.nokol = pick(nokols, "NOKOL")
    if result.nokol and mentioned and nokol_companies[result.nokol] not in mentioned:
        result.nokol = None
        result.reasons.append("NOKOL dan nama perusahaan bertentangan")
    if not result.nokol and unknown:
        result.reasons.append("NOKOL belum terdaftar: " + ", ".join(sorted(unknown)))
    return result
