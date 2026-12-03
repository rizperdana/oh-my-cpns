#!/usr/bin/env python3
"""Scrape CPNS formations (incl. salary) from the public SSCASN portal API.

Sumber: `portal/api/event` (daftar event) lalu satu payload per event di
`portal/api/spf/<event_id>` — persis data yang dipakai halaman /daftar-formasi.
Satu baris = satu *jenis formasi* sebuah jabatan pada unit/lokasi; baris
digabung jadi satu formasi per (instansi, jabatan, pendidikan, lokasi, usia),
lalu kuota tiap jenis dilipat ke quota_umum / quota_papua / quota_disabilitas /
quota_cumlaude. Hanya pengadaan CPNS yang disimpan; event PPPK dilewati.

Output:
    data/formations.json               list of formation records
    data/formation-requirements.json   { requirements_id: [str, ...] }

Usage:
    python3 scripts/scrape_formations.py [--cache /tmp/spf-events]
"""
import hashlib
import json
import os
import re
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from extract_formations import edu_level, skb_group  # noqa: E402

API = "https://api-rekrutmen.bkn.go.id/portal/api"
CACHE = "/tmp/spf-events"
OUT = os.path.join(ROOT, "data", "formations.json")
OUT_REQ = os.path.join(ROOT, "data", "formation-requirements.json")

AGENCY_SHORT = {
    "Kementerian Kehutanan": "Kemenhut",
    "Kepolisian Negara": "Polri",
    "Kementerian Kelautan dan Perikanan": "KKP",
    "Badan Gizi Nasional": "BGN",
    "Kementerian Koperasi": "Kemenkop",
    "Kementerian Hukum": "Kemenkum",
    "Badan Pemeriksa Keuangan": "BPK",
    "Kejaksaan Republik Indonesia": "Kejaksaan",
    "Badan Pengawasan Keuangan dan Pembangunan": "BPKP",
    "Mahkamah Agung RI": "MA",
    "Kementerian Hak Asasi Manusia": "Kemenham",
    "Badan Siber dan Sandi Negara": "BSSN",
}

JENIS = {
    "UMUM": "quota_umum",
    "PUTRA/PUTRI PAPUA": "quota_papua",
    "PENYANDANG DISABILITAS": "quota_disabilitas",
    "LULUSAN TERBAIK": "quota_cumlaude",
}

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
KAB_RE = re.compile(r"\b(Kab\.|Kabupaten|Kota)\s+([A-Z][A-Za-z .]{2,40})")


def fetch_json(url):
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/141 Safari/537.36",
        "accept": "application/json",
    })
    with urllib.request.urlopen(req, timeout=240) as res:
        return json.loads(res.read().decode("utf-8"))


def load(cache_dir):
    """Baris CPNS dari seluruh event; tiap event di-cache per event_id."""
    os.makedirs(cache_dir, exist_ok=True)
    events_file = os.path.join(cache_dir, "events.json")
    if os.path.exists(events_file):
        events = json.load(open(events_file, encoding="utf-8"))
    else:
        events = fetch_json(f"{API}/event")
        json.dump(events, open(events_file, "w", encoding="utf-8"))
    rows = []
    for ev in events["data"]:
        path = os.path.join(cache_dir, f"spf-{ev['event_id']}.json")
        if os.path.exists(path):
            payload = json.load(open(path, encoding="utf-8"))
        else:
            payload = fetch_json(f"{API}/spf/{ev['event_id']}")
            json.dump(payload, open(path, "w", encoding="utf-8"))
        rows.extend(payload.get("data") or [])
    return rows


def agency_short(name):
    if name in AGENCY_SHORT:
        return AGENCY_SHORT[name]
    return "".join(w[0] for w in re.findall(r"[A-Za-z]+", name) if w.lower() not in {"dan", "ri"}).upper()[:8]


def location_of(lokasi):
    up = lokasi.upper()
    for p in PROVINCES:
        if p in up:
            return p.title()
    m = KAB_RE.search(lokasi)
    if m:
        return f"{m.group(1)} {m.group(2).strip()}"
    return ""


def units_of(lokasi):
    parts = [p.strip() for p in lokasi.split("|") if p.strip()]
    return " | ".join(parts[1:]) if len(parts) > 1 else ""


def group_key(r):
    return (r["instansi"], r["nama_jabatan"], r.get("nama_pendidikan") or "",
            r["lokasi_formasi"], r.get("usia_min") or 0, r.get("usia_max") or 0)


def req_id(reqs):
    blob = "\u0001".join(sorted(x["nama"] for x in reqs))
    return hashlib.sha1(blob.encode()).hexdigest()[:12]


def main():
    cache = CACHE
    args = sys.argv[1:]
    if "--cache" in args:
        cache = args[args.index("--cache") + 1]
    payload_rows = load(cache)
    rows = [r for r in payload_rows if r.get("jenis_pengadaan") == "CPNS"]

    groups = {}
    order = []
    for r in rows:
        k = group_key(r)
        if k not in groups:
            groups[k] = []
            order.append(k)
        groups[k].append(r)

    requirements = {}
    out = []
    salary_conflicts = 0
    for k in order:
        members = groups[k]
        first = members[0]
        agency = first["instansi"]
        title = first["nama_jabatan"]
        short = agency_short(agency)
        quotas = {"quota_umum": 0, "quota_papua": 0, "quota_disabilitas": 0, "quota_cumlaude": 0}
        jenis_seen = []
        for m in members:
            jenis_seen.append(m["jenis_formasi"])
            key = JENIS.get(m["jenis_formasi"])
            if key:
                quotas[key] += int(m.get("jumlah") or 0)
        pendidikan = first.get("nama_pendidikan") or ""
        education = " · ".join(p.strip() for p in pendidikan.split("|") if p.strip()) or ""
        lokasi = first.get("lokasi_formasi") or ""
        salaries = [(m.get("penghasilan_min"), m.get("penghasilan_max")) for m in members
                    if m.get("penghasilan_min") and m.get("penghasilan_max")]
        if len(set(salaries)) > 1:
            salary_conflicts += 1
        smin = min((s[0] for s in salaries), default=None)
        smax = max((s[1] for s in salaries), default=None)

        reqs = first.get("persyaratan") or []
        rid = req_id(reqs) if reqs else None
        if rid:
            names = [x["nama"].strip() for x in reqs if x.get("nama")]
            existing = requirements.get(rid)
            if existing and existing != names:
                # Same set, different order — keep the longer text.
                if len(names) > len(existing):
                    requirements[rid] = names
            else:
                requirements[rid] = names

        fid = "sscasn-" + hashlib.sha1("|".join(map(str, k)).encode()).hexdigest()[:10]
        out.append({
            "id": fid,
            "agency": agency,
            "agency_short": short,
            "title": title,
            "code": first.get("jabatan_kode") or "",
            "education": education,
            "education_level": edu_level(education),
            "unit": units_of(lokasi),
            "location": location_of(lokasi),
            "quota_umum": quotas["quota_umum"],
            "quota_disabilitas": quotas["quota_disabilitas"],
            "quota_papua": quotas["quota_papua"],
            "quota_cumlaude": quotas["quota_cumlaude"],
            "quota_total": sum(quotas.values()),
            "skb_group": skb_group(title, short),
            "pdf": None,
            "page": None,
            "salary_min": smin,
            "salary_max": smax,
            "usia_min": first.get("usia_min"),
            "usia_max": first.get("usia_max"),
            "jenis_formasi": ", ".join(sorted(set(jenis_seen))),
            "jobdesc": (first.get("jobdesc") or "").strip() or None,
            "requirements_id": rid,
            "source": first.get("nama_event"),
        })

    out.sort(key=lambda f: (-f["quota_total"], f["agency"], f["title"]))
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(requirements, open(OUT_REQ, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    agencies = len({f["agency"] for f in out})
    print(f"rows={len(rows)} formations={len(out)} agencies={agencies} "
          f"quota={sum(f['quota_total'] for f in out)} requirements={len(requirements)} "
          f"salary_conflicts={salary_conflicts}")
    print(f"wrote {OUT} ({os.path.getsize(OUT)} B), {OUT_REQ} ({os.path.getsize(OUT_REQ)} B)")


if __name__ == "__main__":
    main()
