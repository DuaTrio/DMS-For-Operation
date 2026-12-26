"""Membuat file uji DMS di folder ini. Semua isinya data karangan.

    python buat_file_uji.py        # putaran 1
    python buat_file_uji.py 2      # isi berbeda, supaya tidak dianggap duplikat dari putaran sebelumnya
"""

import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RUN = sys.argv[1] if len(sys.argv) > 1 else "1"
MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni",
          "Juli", "Agustus", "September", "Oktober", "November", "Desember"]
CATEGORIES = ["BUREKOL", "MAINTENANCE", "SETORAN", "SPLIT"]
NOKOLS = ["100200301", "100200302", "100200303", "100200304"]


def text_of(label: str) -> str:
    return f"DATA UJI DMS (karangan) - putaran {RUN} - {label}"


def csv(path: Path, label: str) -> None:
    path.write_text(f"keterangan,nilai\n{text_of(label)},100000\n", encoding="utf-8")


def pdf(path: Path, label: str) -> None:
    line = text_of(label).replace("(", "[").replace(")", "]")
    stream = f"BT /F1 12 Tf 60 760 Td ({line}) Tj ET".encode("latin-1", "replace")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R "
        b"/Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n%s\nendstream" % (len(stream), stream),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = bytearray(b"%PDF-1.4\n"), []
    for number, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n%s\nendobj\n" % (number, body)
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    out += b"".join(b"%010d 00000 n \n" % o for o in offsets)
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref)
    path.write_bytes(bytes(out))


def _office(path: Path, main_part: str, main_type: str, parts: dict[str, str]) -> None:
    content_types = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        f'<Override PartName="/{main_part}" ContentType="{main_type}"/>'
        + ('<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/'
           'vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' if main_part.startswith("xl/") else "")
        + "</Types>")
    rels = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
        f'officeDocument" Target="{main_part}"/></Relationships>')
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", content_types)
        z.writestr("_rels/.rels", rels)
        for name, body in parts.items():
            z.writestr(name, '<?xml version="1.0" encoding="UTF-8"?>' + body)


def xlsx(path: Path, label: str) -> None:
    ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    _office(path, "xl/workbook.xml",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml", {
        "xl/workbook.xml": f'<workbook xmlns="{ns}" xmlns:r="{rel}"><sheets>'
                           '<sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>',
        "xl/_rels/workbook.xml.rels": '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/'
                                      f'relationships"><Relationship Id="rId1" Type="{rel}/worksheet" '
                                      'Target="worksheets/sheet1.xml"/></Relationships>',
        "xl/worksheets/sheet1.xml": f'<worksheet xmlns="{ns}"><sheetData><row r="1">'
                                    f'<c r="A1" t="inlineStr"><is><t>{text_of(label)}</t></is></c>'
                                    "</row></sheetData></worksheet>",
    })


def docx(path: Path, label: str) -> None:
    ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
    _office(path, "word/document.xml",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml", {
        "word/document.xml": f'<w:document xmlns:w="{ns}"><w:body><w:p><w:r><w:t>{text_of(label)}</w:t>'
                             "</w:r></w:p></w:body></w:document>",
    })


WRITERS = {"csv": csv, "pdf": pdf, "xlsx": xlsx, "docx": docx}


def make(relative: str, label: str | None = None) -> None:
    path = ROOT / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    WRITERS[path.suffix[1:]](path, label or relative)


def main() -> None:
    for folder in ROOT.iterdir():
        if folder.is_dir() and folder.name[:2].isdigit():
            shutil.rmtree(folder)

    for name in ("SETORAN_JANUARI_2026_100200301.csv", "BUREKOL Februari 2026 100200302.xlsx",
                 "MAINTENANCE_2026-03_100200303.pdf", "SPLIT_APRIL_2026_100200304.docx",
                 "setoran mei 2026 PT Sinar Abadi.csv"):
        make(f"01_normal/{name}")

    for name in ("laporan bulanan.xlsx", "SETORAN_100200301.csv", "SETORAN_BUREKOL_Juni_2026_100200301.csv",
                 "SETORAN_Juni_2026_999888777.csv", "SETORAN_Juni_2026_100200301_PT_MAJU_BERSAMA.csv"):
        make(f"02_perlu_klasifikasi/{name}")

    make("03_duplikat_dan_nama_bentrok/SETORAN_Juli_2026_100200301.csv", "asli")
    make("03_duplikat_dan_nama_bentrok/salinan SETORAN_Juli_2026_100200301.csv", "asli")
    make("03_duplikat_dan_nama_bentrok/SPLIT_Juli_2026_100200302 bagian A.csv", "bagian A")
    make("03_duplikat_dan_nama_bentrok/SPLIT_Juli_2026_100200302 bagian B.csv", "bagian B")

    invalid = ROOT / "04_tidak_valid"
    invalid.mkdir()
    (invalid / "SETORAN_Juni_2026_100200301 rusak.pdf").write_text("ini bukan PDF", encoding="utf-8")
    (invalid / "SETORAN_Juni_2026_100200301 palsu.xlsx").write_text("ini bukan Excel", encoding="utf-8")
    (invalid / "SETORAN_Juni_2026_100200301 kosong.csv").write_bytes(b"")
    (invalid / "catatan.txt").write_text(text_of("ekstensi tidak diizinkan"), encoding="utf-8")

    for name in ("MAINTENANCE/September 2026/100200303/rekap.csv", "BUREKOL/Oktober 2026/100200304/rekap.xlsx",
                 "SETORAN/November 2026/100200302/bukti.pdf"):
        make(f"05_unggah_folder/{name}")

    work = ROOT / "06_zip" / "isi"
    names = [f"SETORAN/2025/SETORAN_{m}_2025_100200303.csv" for m in MONTHS[:6]] + ["lain/tanpa keterangan.csv"]
    for name in names:
        make(f"06_zip/isi/{name}")
    with zipfile.ZipFile(ROOT / "06_zip" / "paket_setoran_2025.zip", "w", zipfile.ZIP_DEFLATED) as z:
        for name in names:
            z.write(work / name, name)
    shutil.rmtree(work)

    for i in range(200):
        make(f"07_massal_200_file/{CATEGORIES[i % 4]}_{MONTHS[(i // 4) % 12]}_2024_{NOKOLS[(i // 48) % 4]}_{i + 1:03d}.csv")

    extra = ROOT / "08_impor_nokol"
    extra.mkdir()
    (extra / "nokol_tambahan.csv").write_text(
        "nokol,company\n100200305,PT BUMI LESTARI\n100200306,PT TIRTA MANDIRI\n"
        "100200301,PT SINAR ABADI\n12AB,PT SALAH FORMAT\n", encoding="utf-8")
    make("08_impor_nokol/SETORAN_Desember_2026_100200305.csv")
    make("08_impor_nokol/BUREKOL_Desember_2026_100200306.csv")

    total = sum(1 for p in ROOT.rglob("*") if p.is_file() and p.parent != ROOT)
    print(f"Putaran {RUN}: {total} file uji dibuat di {ROOT}")


if __name__ == "__main__":
    main()
