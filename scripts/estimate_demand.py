#!/usr/bin/env python3
"""Estimasi jumlah pelamar per formasi dari data pelamar CPNS 2024.

Basis: api-sscasn.vercel.app (salinan komunitas portal SSCASN, snapshot 5 Nov
2024) — 111.921 baris, 247.176 kursi, 3,03 juta pelamar Memenuhi Syarat,
lengkap dengan jumlah pelamar per formasi (`jumlah_ms`). Portal BKN tidak
menerbitkan angka pelamar untuk seleksi yang sedang berjalan, jadi angka 2026
di sini estimasi.

Model: rasio pelamar per kursi hierarkis. Mulai dari rasio nasional, lalu
menyusut ke sel yang makin sempit (jenjang → instansi → jenjang×rumpun →
instansi×jenjang → instansi×jenjang×rumpun) dengan rasio-of-sums berprior K
kursi. Sel tipis otomatis tertarik ke induknya, jadi tidak ada faktor yang
dikalikan berlapis (versi perkalian faktor meledak: 321 ribu pelamar untuk
satu formasi). Pengali akhir hanya kuota formasi itu sendiri.

Output:
    data/demand-2024.json      model + skor backtest
    data/formations.json       ditambahi est_applicants/est_low/est_high/odds/demand

Pemakaian:
    python3 scripts/estimate_demand.py                  # bangun model + tempel
    python3 scripts/estimate_demand.py --cache /tmp/x   # snapshot 2024 lain
"""
import json
import os
import random
import re
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from extract_formations import edu_level, skb_group  # noqa: E402

SNAP_API = "https://api-sscasn.vercel.app/api/formasi?limit=100&page="
SNAP = "/tmp/cpns2024.json"
MODEL = os.path.join(ROOT, "data", "demand-2024.json")
FORMATIONS = os.path.join(ROOT, "data", "formations.json")

# Kursi prior penyusutan: sel dengan kursi < K hampir sama dengan induknya.
K = 80
# Sel di bawah ambang kursi dilewati; induk yang dipakai.
MIN = {"edu": 120, "agency": 80, "edu_group": 60, "agency_edu": 60, "agency_edu_group": 40}
LEVELS = ("edu", "agency", "edu_group", "agency_edu", "agency_edu_group")


def norm_agency(name):
    s = re.sub(r"\b(kementerian|badan|republik|indonesia|negara|ri|dan|nasional)\b", " ", name.lower())
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def key_edu(r):
    return r["edu"]


def key_agency(r):
    return r["agency"]


def key_edu_group(r):
    return f'{r["edu"]}|{r["group"]}'


def key_agency_edu(r):
    return f'{r["agency"]}|{r["edu"]}'


def key_agency_edu_group(r):
    return f'{r["agency"]}|{r["edu"]}|{r["group"]}'


KEYS = {
    "edu": key_edu,
    "agency": key_agency,
    "edu_group": key_edu_group,
    "agency_edu": key_agency_edu,
    "agency_edu_group": key_agency_edu_group,
}


def fetch_2024(cache):
    if os.path.exists(cache):
        return json.load(open(cache, encoding="utf-8"))
    rows, page = [], 1
    while True:
        req = urllib.request.Request(SNAP_API + str(page), headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=120) as res:
            payload = json.loads(res.read().decode("utf-8"))
        rows.extend(payload["data"])
        total = payload["pagination"]["total_pages"]
        if page >= total:
            break
        page += 1
    json.dump(rows, open(cache, "w", encoding="utf-8"), ensure_ascii=False)
    return rows


def spearman(a, b):
    def ranks(v):
        order = sorted(range(len(v)), key=lambda i: v[i])
        out = [0.0] * len(v)
        i = 0
        while i < len(order):
            j = i
            while j + 1 < len(order) and v[order[j + 1]] == v[order[i]]:
                j += 1
            avg = (i + j) / 2 + 1
            for k in range(i, j + 1):
                out[order[k]] = avg
            i = j + 1
        return out

    ra, rb = ranks(a), ranks(b)
    n = len(a)
    if n < 2:
        return 0.0
    ma, mb = sum(ra) / n, sum(rb) / n
    num = sum((x - ma) * (y - mb) for x, y in zip(ra, rb))
    da = sum((x - ma) ** 2 for x in ra) ** 0.5
    db = sum((y - mb) ** 2 for y in rb) ** 0.5
    return num / (da * db) if da and db else 0.0


def quarters(rows):
    """Satu baris 2024 -> kunci sel + (pelamar MS, kursi)."""
    out = []
    for r in rows:
        seats = int(r.get("jumlah_formasi") or 0)
        ms = int(r.get("jumlah_ms") or 0)
        if seats <= 0:
            continue
        out.append({
            "seats": seats,
            "ms": ms,
            "edu": edu_level(r.get("pendidikan_nm") or "") or "lain",
            "group": skb_group(r.get("jabatan_nm") or "", r.get("ins_nm") or ""),
            "agency": norm_agency(r.get("ins_nm") or ""),
        })
    return out


def _cells(rows, fn):
    table = {}
    for r in rows:
        cell = table.setdefault(fn(r), [0, 0])
        cell[0] += r["ms"]
        cell[1] += r["seats"]
    return {k: (ms / seats if seats else 0.0, seats) for k, (ms, seats) in table.items()}


def fit(rows):
    return {
        "pooled": sum(r["ms"] for r in rows) / max(1, sum(r["seats"] for r in rows)),
        **{name: _cells(rows, KEYS[name]) for name in LEVELS},
        "rows": len(rows),
        "seats": sum(r["seats"] for r in rows),
        "applicants": sum(r["ms"] for r in rows),
    }


def predict(model, rec):
    """Rasio pelamar/kursi: nasional, menyusut ke sel makin sempit."""
    ratio = model["pooled"]
    for name in LEVELS:
        cell = model[name].get(KEYS[name](rec))
        if cell and cell[1] >= MIN[name]:
            ms, seats = cell[0] * cell[1], cell[1]
            ratio = (ms + K * ratio) / (seats + K)
    return ratio * rec["seats"]


def thresholds(rows):
    """Terciles peluang (kursi/pelamar) 2024, tertimbang kursi."""
    pairs = sorted((r["seats"] / r["ms"], r["seats"]) for r in rows if r["ms"] > 0)
    total = sum(w for _, w in pairs)
    cuts, acc = [], 0
    for odds, w in pairs:
        acc += w
        if not cuts and acc >= total / 3:
            cuts.append(round(odds, 3))
        elif len(cuts) == 1 and acc >= 2 * total / 3:
            cuts.append(round(odds, 3))
            break
    return {"padat": cuts[0], "sepi": cuts[1]} if len(cuts) == 2 else {"padat": 0.12, "sepi": 0.5}


def demand_label(odds, cuts):
    return "padat" if odds < cuts["padat"] else "sepi" if odds >= cuts["sepi"] else "sedang"


def build(cache):
    rows = fetch_2024(cache)
    recs = quarters(rows)
    random.seed(7)
    random.shuffle(recs)
    split = int(len(recs) * 0.8)
    train, test = recs[:split], recs[split:]
    model = fit(train)
    model["thresholds"] = thresholds(train)

    hold = [r for r in test if r["seats"] >= 3]
    actual = [r["ms"] / r["seats"] for r in hold]
    pred = [predict(model, r) / r["seats"] for r in hold]
    err = sorted(abs(p - a) / a for p, a in zip(pred, actual) if a > 0)
    model["backtest"] = {
        "holdout_rows": len(hold),
        "spearman_ratio": round(spearman(pred, actual), 3),
        "median_rel_error": round(err[len(err) // 2], 3),
    }
    model["source"] = {
        "snapshot": "api-sscasn.vercel.app, 5 Nov 2024",
        "rows": model.pop("rows"),
        "seats": model.pop("seats"),
        "applicants": model.pop("applicants"),
    }
    model["shrinkage_seats"] = K
    model["min_seats"] = MIN
    json.dump(model, open(MODEL, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    formations = json.load(open(FORMATIONS, encoding="utf-8"))
    apply(model, formations)
    json.dump(formations, open(FORMATIONS, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    b = model["backtest"]
    print(f"model: pooled={model['pooled']:.2f} pelamar/kursi, spearman={b['spearman_ratio']} "
          f"median_err={b['median_rel_error']}, padat<{model['thresholds']['padat']} "
          f"sepi>={model['thresholds']['sepi']}")
    print(f"applied to {len(formations)} formations -> {MODEL}")


def apply(model, formations):
    cuts = model["thresholds"]
    for f in formations:
        rec = {
            "edu": f.get("education_level") or "lain",
            "group": f.get("skb_group") or "administrasi",
            "agency": norm_agency(f.get("agency") or ""),
            "seats": max(1, int(f.get("quota_total") or 1)),
        }
        est = predict(model, rec)
        # 0 pelamar sah memang kejadian nyata (22% kursi 2024), jadi lantai
        # estimasi rendah; plafon menahan pembagian dengan kursi 1.
        est = max(0.3, min(est, rec["seats"] * 60))
        odds = rec["seats"] / est if est else 0.0
        f["est_applicants"] = round(est)
        f["est_low"] = round(est * 0.6)
        f["est_high"] = round(est * 1.7)
        f["odds"] = round(odds, 3)
        f["demand"] = demand_label(odds, cuts)
    return formations


if __name__ == "__main__":
    args = sys.argv[1:]
    cache = args[args.index("--cache") + 1] if "--cache" in args else SNAP
    build(cache)
