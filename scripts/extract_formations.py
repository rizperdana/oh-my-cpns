#!/usr/bin/env python3
"""Extract formation rows from CPNS 2026 announcement PDFs.

Each announcement publishes a table of (jabatan, kualifikasi pendidikan, unit
penempatan, jenis kebutuhan, jumlah). Adapters below map every publisher's own
column layout onto one flat record:

    id, agency, agency_short, title, code, education, education_level, unit,
    location, quota_umum, quota_disabilitas, quota_papua, quota_cumlaude,
    quota_total, skb_group, pdf, page

Usage:
    python3 scripts/extract_formations.py                # every adapter
    python3 scripts/extract_formations.py bpk polri      # only those
"""
import json
import os
import re
import sys

import pdfplumber

PDF_DIR = "/home/anon/Documents/CCCPPNNSSSS"
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "formations")

DASH = {"", "-", "–", "—", ".", None}


def num(v):
    """Parse a quota cell. Returns 0 for dashes/blank, None for non-numeric junk."""
    if v in DASH:
        return 0
    s = str(v).strip()
    if s in DASH:
        return 0
    s = s.replace(".", "").replace(",", ".").replace(" ", "")
    m = re.fullmatch(r"\d+(?:\.\d+)?", s)
    if not m:
        return None
    return int(float(s))


def clean(v):
    if v is None:
        return ""
    return re.sub(r"\s*\n\s*", " ", str(v)).strip()


def squash(v):
    """Header cells in rotated/vertical text come out as 'U / m / u / m'."""
    return re.sub(r"[\s/]+", "", clean(v)).lower()


EDU_RE = [
    (r"(S-2|S2|MAGISTER)", "S-2"),
    (r"(S-1|S1|SARJANA|D-IV|D4)", "S-1"),
    (r"(D-III|D3)", "D-III"),
    (r"(D-II|D2|D-I|D1)", "D-I"),
    (r"(SMA|SMK|SLTA|SEDERAJAT)", "SMA"),
]


def edu_level(text):
    up = text.upper()
    for pat, level in EDU_RE:
        if re.search(pat, up):
            return level
    return ""


PROVINCES = [
    "ACEH", "SUMATERA UTARA", "SUMATERA BARAT", "RIAU", "JAMBI", "BENGKULU",
    "SUMATERA SELATAN", "LAMPUNG", "BANGKA BELITUNG", "KEPULAUAN RIAU",
    "DKI JAKARTA", "DAERAH KHUSUS JAKARTA", "JAWA BARAT", "JAWA TENGAH",
    "DAERAH ISTIMEWA YOGYAKARTA", "JAWA TIMUR", "BANTEN", "BALI",
    "NUSA TENGGARA BARAT", "NUSA TENGGARA TIMUR", "KALIMANTAN BARAT",
    "KALIMANTAN TENGAH", "KALIMANTAN SELATAN", "KALIMANTAN TIMUR",
    "KALIMANTAN UTARA", "SULAWESI UTARA", "SULAWESI TENGAH", "SULAWESI SELATAN",
    "SULAWESI TENGGARA", "GORONTALO", "SULAWESI BARAT", "MALUKU",
    "MALUKU UTARA", "PAPUA", "PAPUA BARAT",
]


def location(unit):
    up = unit.upper()
    for p in PROVINCES:
        if p in up:
            return p.title()
    for city in ("JAKARTA", "DEPOK", "BOGOR", "BATAM", "YOGYAKARTA"):
        if city in up:
            return city.title()
    return ""


# Order matters: first match wins.
GROUP_RULES = [
    ("siber", r"SIBER|KEAMANAN INFORMASI|KRIPTOGRAFI|SANDIMAN|PENYADAP"),
    ("intelijen", r"INTELIJEN|INTEL|ANALIS INTEL"),
    ("imigrasi-pemasyarakatan", r"IMIGRASI|PEMASYARAKATAN|LAPAS|RUMAH TAHANAN|BIMBINGAN KEMASYARAKATAN|PASPORT"),
    ("peradilan", r"JAKSA|HAKIM|PANITERA|PERADILAN|KEJAKSAAN|PENGADILAN|MAHKAMAH"),
    ("kesehatan", r"KESEHATAN|DOKTER|PERAWAT|BIDAN|APOTEKER|FARMASI|NUTRISIONIS|GIZI|SANITARIAN|RADIOLOG|ANALIS LABORATORIUM|PSIKOLOG KLINIS|VETERINER"),
    ("kehutanan", r"KEHUTANAN|HUTAN|MANGGALA AGNI|POLISI KEHUTANAN|PENYULUH KEHUTANAN|KONSERVASI SUMBER DAYA ALAM"),
    ("lingkungan", r"LINGKUNGAN|PENGENDALIAN PENCEMARAN|LIMBAH|KONSERVASI"),
    ("pertanian", r"PERTANIAN|PETERNAKAN|PERKEBUNAN|PANGAN|AGRIBISNIS|PENYULUH PERTANIAN|KARANTINA"),
    ("pendidikan", r"GURU|PENDIDIK|DOSEN|PENGAJAR|PUSTAKAWAN|WIDYAISWARA"),
    ("statistik", r"STATISTIK|SENSUS|DATA DAN INFORMASI|PENGOLAH DATA"),
    ("it", r"PRANATA KOMPUTER|SISTEM INFORMASI|TEKNOLOGI INFORMASI|PROGRAMMER|ADMINISTRATOR DATABASE|JARINGAN"),
    ("komunikasi", r"KOMUNIKASI|HUMAS|HUBUNGAN MASYARAKAT|JURNALISTIK|PROTOKOL|KEPROTOKOLAN|PENERANGAN"),
    ("diplomasi", r"DIPLOMAT|HUBUNGAN INTERNASIONAL|DIPLOMASI"),
    ("hankam", r"HANKAM|PERTAHANAN|KEAMANAN NEGARA|PERTAHANAN NEGARA|BELANEGARA"),
    ("psikologi-sdm", r"PSIKOLOGI|SUMBER DAYA MANUSIA|KONSELOR SDM|MANAJEMEN SDM|KEpegawaian|PEGAWAI"),
    ("koperasi-ekonomi", r"KOPERASI|USAHA KECIL|UMKM|EKONOMI KREATIF"),
    ("keuangan", r"AUDITOR|AKUNTAN|KEUANGAN|PAJAK|ANGGARAN|PERBENDAHARAAN|BEA CUKAI|PENGELOLA KEUANGAN|VERIFIKATOR"),
    ("hukum", r"HUKUM|PERUNDANG|LEGAL|PERANCANG PERATURAN|PENYULUH HUKUM"),
    ("administrasi", r"ADMINISTRASI|TATA USAHA|ARSIP|PERENCANA|KEBIJAKAN|ORGANISASI|KERJA SAMA|MANAJEMEN|PENGADAAN|UMUM"),
]


def skb_group(title, agency_short):
    hay = f"{title} {agency_short}".upper()
    for key, pat in GROUP_RULES:
        if re.search(pat, hay):
            return key
    return "administrasi"

SUMMARY_ROW = re.compile(r"^(total|jumlah|sub\s*total|grand\s*total)\b", re.I)


class Sink:
    def __init__(self, agency, short, pdf):
        self.rows = []
        self.agency = agency
        self.short = short
        self.pdf = pdf

    def add(self, title, education="", unit="", quotas=(0, 0, 0, 0), total=None,
            location_=None, page=None, code=""):
        title = clean(title)
        education = clean(education)
        if not title or SUMMARY_ROW.match(title):
            return
        umum, disab, papua, cum = quotas
        umum = num(umum) or 0
        disab = num(disab) or 0
        papua = num(papua) or 0
        cum = num(cum) or 0
        total = num(total) if total is not None else None
        if total is None:
            total = umum + disab + papua + cum
        if total == 0 and umum == disab == papua == cum == 0:
            return
        self.rows.append({
            "agency": self.agency,
            "agency_short": self.short,
            "title": title,
            "code": clean(code),
            "education": education,
            "education_level": edu_level(education),
            "unit": clean(unit),
            "location": location_ or location(clean(unit)),
            "quota_umum": umum,
            "quota_disabilitas": disab,
            "quota_papua": papua,
            "quota_cumlaude": cum,
            "quota_total": total,
            "skb_group": skb_group(title, self.short),
            "pdf": self.pdf,
            "page": page,
        })


# --------------------------------------------------------------------------
# adapters
# --------------------------------------------------------------------------

def pdf(name):
    return pdfplumber.open(os.path.join(PDF_DIR, name))


def adapt_bpk():
    """Lampiran 1: No | Jabatan | Regional | Kualifikasi | Umum | Papua | Disab | Jumlah.

    Each (jabatan, regional) block has one row per kualifikasi; the first two
    columns are blank on continuation rows and "Jumlah ..." rows are subtotals.
    """
    s = Sink("Badan Pemeriksa Keuangan", "BPK", "Formasi BPK 2026.pdf")
    with pdf("Formasi BPK 2026.pdf") as doc:
        for pno in range(9, 14):
            jabatan, regional = "", ""
            for t in doc.pages[pno].extract_tables():
                if not t or len(t[0]) < 8:
                    continue
                for r in t[2:]:
                    if len(r) < 8:
                        continue
                    edu = clean(r[3])
                    if not edu or re.match(r"(?i)^(jumlah|total)", edu):
                        continue
                    if clean(r[1]):
                        jabatan = clean(r[1])
                    if clean(r[2]):
                        regional = clean(r[2])
                    if num(r[7]) in (None, 0):
                        continue
                    s.add(jabatan, edu, regional, (r[4], r[6], r[5], 0), None,
                          page=pno + 1)
    return s.rows


def adapt_bpkp():
    """No | Jabatan | Formasi | Unit Kerja Penempatan | Jumlah."""
    s = Sink("Badan Pengawasan Keuangan dan Pembangunan", "BPKP", "Formasi BPKP 2026.pdf")
    with pdf("Formasi BPKP 2026.pdf") as doc:
        for pno in range(12, len(doc.pages)):
            for t in doc.pages[pno].extract_tables():
                if not t or len(t[0]) < 5:
                    continue
                for r in t[1:]:
                    if len(r) < 5 or num(r[0]) is None:
                        continue
                    title, formasi, unit, jumlah = r[1], clean(r[2]).lower(), r[3], r[4]
                    s.add(title, "", unit, (
                        jumlah if formasi.startswith("umum") else 0,
                        jumlah if "disab" in formasi else 0,
                        jumlah if "papua" in formasi else 0,
                        jumlah if "cum" in formasi else 0,
                    ), jumlah, page=pno + 1)
    return s.rows


def adapt_bssn():
    """NO | JABATAN | KUALIFIKASI | UNIT | LOKASI | UMUM | KHUSUS | JUMLAH."""
    s = Sink("Badan Siber dan Sandi Negara", "BSSN", "Formasi BSSN 2026.pdf")
    with pdf("Formasi BSSN 2026.pdf") as doc:
        for pno in range(12, len(doc.pages)):
            for t in doc.pages[pno].extract_tables():
                if not t or len(t[0]) < 8:
                    continue
                for r in t[3:]:
                    if len(r) < 8 or num(r[0]) is None:
                        continue
                    s.add(r[1], r[2], r[3], (r[5], r[6], 0, 0), r[7],
                          location_=clean(r[4]), page=pno + 1)
    return s.rows


def adapt_kejagung():
    """18 cols. Data rows: No | Jabatan | Kualifikasi | Umum | . | Cumlaude | . |
    Disabilitas | . | Putra/Putri Papua | . | Jumlah."""
    s = Sink("Kejaksaan Agung", "KEJAGUNG", "Formasi Kejagung 2026.pdf")
    with pdf("Formasi Kejagung 2026.pdf") as doc:
        for pno in range(1, len(doc.pages)):
            for t in doc.pages[pno].extract_tables():
                if not t or len(t[0]) < 16:
                    continue
                for r in t:
                    if len(r) < 16 or num(r[0]) is None:
                        continue
                    s.add(r[1], r[2], "", (r[3], r[9], r[12], r[6]), r[15],
                          page=pno + 1)
    return s.rows


def adapt_kemenkop():
    """No | Jabatan | Unit | Kualifikasi | Umum | Papua | Disab | ? | Jumlah."""
    s = Sink("Kementerian Koperasi", "KEMENKOP", "Formasi Kemenkop 2026.pdf")
    last = {"no": None, "title": None, "unit": None}
    with pdf("Formasi Kemenkop 2026.pdf") as doc:
        for pno in range(35, len(doc.pages)):
            for t in doc.pages[pno].extract_tables():
                if not t or len(t[0]) < 9:
                    continue
                for r in t:
                    if len(r) < 9:
                        continue
                    if num(r[0]) is not None:
                        last["no"] = r[0]
                    if clean(r[1]):
                        last["title"] = r[1]
                    if clean(r[2]):
                        last["unit"] = r[2]
                    if num(r[8]) in (None, 0):
                        continue
                    s.add(last["title"], r[3], last["unit"],
                          (r[4], r[6], r[5], 0), r[8], page=pno + 1)
    return s.rows


def adapt_kemenkum():
    """No | Jabatan | Kualifikasi | Unit | (5) Umum | (8) Cumlaude | (10) Disab | (11) Papua | (12) Jumlah."""
    s = Sink("Kementerian Hukum", "KEMENKUM", "Formasi Kemenkum 2026.pdf")
    with pdf("Formasi Kemenkum 2026.pdf") as doc:
        for pno in range(11, len(doc.pages)):
            for t in doc.pages[pno].extract_tables():
                if not t or len(t[0]) < 13:
                    continue
                for r in t[5:]:
                    if len(r) < 13 or num(r[0]) is None:
                        continue
                    s.add(r[1], r[2], r[3], (r[4], r[9], r[10], r[7]), r[12], page=pno + 1)
    return s.rows


def adapt_ham():
    """NO | JABATAN | KUALIFIKASI | Umum | Disab | Cumlaude | Putra/Putri Papua | Total."""
    s = Sink("Kementerian Hak Asasi Manusia", "KEMENHAM", "Formasi Kementerian HAM 2026.pdf")
    last_unit = None
    with pdf("Formasi Kementerian HAM 2026.pdf") as doc:
        for pno in range(11, len(doc.pages)):
            for t in doc.pages[pno].extract_tables():
                if not t or len(t[0]) < 12:
                    continue
                for r in t[4:]:
                    if len(r) < 12 or num(r[0]) is None:
                        continue
                    if clean(r[12]):
                        last_unit = r[12]
                    s.add(r[1], r[2], last_unit or "", (r[3], r[5], r[8], r[6]), r[10],
                          page=pno + 1)
    return s.rows


def adapt_ma():
    """No | Jabatan | Kode | Kualifikasi | Umum | Disab | Papua | Jumlah."""
    s = Sink("Mahkamah Agung", "MA", "Formasi MA 2026.pdf")
    with pdf("Formasi MA 2026.pdf") as doc:
        for pno in range(1, len(doc.pages)):
            for t in doc.pages[pno].extract_tables():
                if not t or len(t[0]) < 16:
                    continue
                for r in t[2:]:
                    if len(r) < 16 or num(r[0]) is None:
                        continue
                    s.add(r[1], r[5], "", (r[7], r[9], r[12], 0), r[15],
                          page=pno + 1, code=r[3])
    return s.rows


def adapt_polri():
    """No. | Jabatan | Unit | Kualifikasi | - | - | - | Jumlah | Jumlah (no header rows)."""
    s = Sink("Kepolisian Negara Republik Indonesia", "POLRI", "Formasi POLRI 2026.pdf")
    with pdf("Formasi POLRI 2026.pdf") as doc:
        for pno in range(11, len(doc.pages)):
            for t in doc.pages[pno].extract_tables():
                if not t or len(t[0]) < 9:
                    continue
                for r in t:
                    if len(r) < 9:
                        continue
                    no = clean(r[0]).rstrip(".").strip()
                    title = clean(r[1])
                    # each page repeats a bare "1..9" column-number header row
                    if not re.fullmatch(r"\d+", no) or not title or title.isdigit():
                        continue
                    s.add(title, r[3], r[2], (r[7], 0, 0, 0), r[8], page=pno + 1)
    return s.rows


def adapt_kemenhut():
    """NO | JABATAN | Umum | Disab | Papua | UNIT | KUALIFIKASI (630 pages)."""
    s = Sink("Kementerian Kehutanan", "KEMENHUT", "Rincian Formasi KEMENHUT 2026.pdf")
    last = {"title": None, "unit": None}
    with pdf("Rincian Formasi KEMENHUT 2026.pdf") as doc:
        for pno, page in enumerate(doc.pages):
            for t in page.extract_tables():
                if not t or len(t[0]) != 7:
                    continue
                for r in t:
                    if len(r) != 7 or num(r[0]) is None:
                        continue
                    if clean(r[1]):
                        last["title"] = r[1]
                    if clean(r[5]):
                        last["unit"] = r[5]
                    # merged-cell rows carry a page total, not a single unit's quota
                    if (num(r[2]) or 0) > 300:
                        continue
                    s.add(last["title"], r[6], last["unit"], (r[2], r[3], r[4], 0), None,
                          page=pno + 1)
    return s.rows


ADAPTERS = {
    "bpk": adapt_bpk,
    "bpkp": adapt_bpkp,
    "bssn": adapt_bssn,
    "kejagung": adapt_kejagung,
    "kemenkop": adapt_kemenkop,
    "kemenkum": adapt_kemenkum,
    "ham": adapt_ham,
    "ma": adapt_ma,
    "polri": adapt_polri,
    "kemenhut": adapt_kemenhut,
}


def main():
    wanted = sys.argv[1:] or list(ADAPTERS)
    os.makedirs(OUT_DIR, exist_ok=True)
    grand = 0
    for key in wanted:
        fn = ADAPTERS.get(key)
        if not fn:
            print(f"unknown adapter: {key}", file=sys.stderr)
            continue
        rows = fn()
        for i, row in enumerate(rows, 1):
            row["id"] = f"{key}-{i:05d}"
        path = os.path.join(OUT_DIR, f"{key}.json")
        with open(path, "w") as fh:
            json.dump(rows, fh, ensure_ascii=False, indent=0)
        total = sum(r["quota_total"] for r in rows)
        grand += len(rows)
        print(f"{key}: {len(rows)} rows, {total} quota -> {path}")
    print(f"\ntotal rows: {grand}")


if __name__ == "__main__":
    main()
