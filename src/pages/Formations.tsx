import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, formatNumber } from "../lib/api";
import { toggleShortlist, useShortlist } from "../lib/shortlist";
import { chanceText, demandBadge, oddsText } from "../lib/demand";
import ComboBox from "../components/ComboBox";
import type { Facets, Formation } from "../lib/types";

interface ListResponse {
  formations: Formation[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export default function Formations() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const agency = params.get("agency") ?? "";
  const level = params.get("level") ?? "";
  const group = params.get("group") ?? "";
  const major = params.get("major") ?? "";
  const sort = params.get("sort") ?? "quota";
  const page = Number(params.get("page") ?? 1) || 1;
  const starred = params.get("shortlist") === "1";
  const shortlistIds = useShortlist();
  const shortlistKey = shortlistIds.join(",");

  const [query, setQuery] = useState(q);
  const [data, setData] = useState<ListResponse | null>(null);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Facets>("/api/formations/facets").then(setFacets).catch(() => undefined);
  }, []);

  useEffect(() => {
    setQuery(q);
  }, [q]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (agency) search.set("agency", agency);
    if (level) search.set("level", level);
    if (group) search.set("group", group);
    if (major) search.set("major", major);
    if (starred) search.set("ids", shortlistKey);
    search.set("sort", sort);
    search.set("page", String(page));
    api<ListResponse>(`/api/formations?${search}`)
      .then((res) => {
        if (!alive) return;
        setData(res);
        setError(null);
      })
      .catch((err: Error) => alive && setError(err.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [q, agency, level, group, major, sort, page, starred, shortlistKey]);

  const activeFilters = [agency, level, group, major].filter(Boolean).length + (starred ? 1 : 0);

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!("page" in patch)) next.delete("page");
    setParams(next, { replace: true });
  };

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <h1>Formasi CPNS {2026}</h1>
          <p className="muted">
            {facets
              ? `${formatNumber(facets.totals.formations)} formasi · ${formatNumber(facets.totals.quota)} kebutuhan dari ${facets.agencies.length} instansi`
              : "Memuat ringkasan formasi…"}
          </p>
        </div>
      </header>

      {facets?.live ? (
        <div className="live-strip" aria-label="Statistik pendaftaran BKN">
          <div>
            <span>Pelamar</span>
            <strong>{formatNumber(facets.live.totals.registered)}</strong>
          </div>
          <div>
            <span>Sudah submit</span>
            <strong>{formatNumber(facets.live.totals.submitted)}</strong>
            <small>{Math.round(facets.live.submitRate * 100)}%</small>
          </div>
          <div>
            <span>Rasio nasional</span>
            <strong>{oddsText(facets.live.totals.registered ? facets.live.quota.published / facets.live.totals.registered : null)}</strong>
            <small>kursi : pelamar</small>
          </div>
          <div>
            <span>Snapshot BKN</span>
            <strong>1 Des 2026</strong>
            <small>09.49 WIB</small>
          </div>
        </div>
      ) : null}

      <form
        className="filters formation-filters"
        onSubmit={(e) => {
          e.preventDefault();
          update({ q: query.trim() });
        }}
      >
        <div className="filter-search">
          <label htmlFor="formation-search" className="sr-only">
            Kata kunci formasi
          </label>
          <input
            id="formation-search"
            className="input grow"
            placeholder="Cari jabatan, instansi, jurusan, atau unit…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Kata kunci formasi"
          />
          <button className="btn btn-primary" type="submit">
            Cari
          </button>
          {activeFilters > 0 || q ? (
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => {
                setQuery("");
                setParams(new URLSearchParams(), { replace: true });
              }}
            >
              Reset
            </button>
          ) : null}
        </div>
        <div className="filter-controls">
          <div className="field">
            <span>Instansi</span>
            <ComboBox
              ariaLabel="Instansi"
              placeholder="Semua instansi"
              clearLabel="Semua instansi"
              value={agency}
              onChange={(v) => update({ agency: v })}
              options={(facets?.agencies ?? []).map((a) => ({ value: a.agency, label: `${a.agency} (${a.n})` }))}
            />
          </div>
          <div className="field">
            <span>Jenjang</span>
            <ComboBox
              ariaLabel="Jenjang"
              placeholder="Semua jenjang"
              clearLabel="Semua jenjang"
              value={level}
              onChange={(v) => update({ level: v })}
              options={(facets?.levels ?? []).map((l) => ({ value: l.level, label: l.level }))}
            />
          </div>
          <div className="field">
            <span>Rumpun SKB</span>
            <ComboBox
              ariaLabel="Rumpun SKB"
              placeholder="Semua rumpun SKB"
              clearLabel="Semua rumpun SKB"
              value={group}
              onChange={(v) => update({ group: v })}
              options={(facets?.groups ?? []).map((g) => ({ value: g.grp, label: `${g.label} (${g.n})` }))}
            />
          </div>
          <div className="field">
            <span>Jurusan</span>
            <ComboBox
              ariaLabel="Jurusan"
              placeholder="Semua jurusan"
              clearLabel="Semua jurusan"
              value={major}
              onChange={(v) => update({ major: v })}
              options={(facets?.majors ?? []).map((m) => ({ value: m.major, label: `${m.major} (${m.n})` }))}
            />
          </div>
          <div className="field">
            <span>Urutkan</span>
            <ComboBox
              ariaLabel="Urutkan"
              placeholder="Urutkan: kuota terbanyak"
              value={sort}
              onChange={(v) => update({ sort: v })}
              options={[
                { value: "quota", label: "Kuota terbanyak" },
                { value: "agency", label: "Instansi A–Z" },
                { value: "title", label: "Jabatan A–Z" },
                { value: "salary", label: "Gaji tertinggi" },
                { value: "odds", label: "Peluang terbesar (BKN)" },
                { value: "applicants", label: "Pelamar terbanyak (BKN)" },
              ]}
            />
          </div>
        </div>
      </form>

      <div className="chips">
        <button
          type="button"
          className={`chip ${starred ? "chip-active" : ""}`}
          aria-pressed={starred}
          onClick={() => update({ shortlist: starred ? "" : "1" })}
        >
          ★ Shortlist ({shortlistIds.length})
        </button>
      </div>

      <p className="muted small formation-note">
        Pelamar = sudah memilih formasi; submit = sudah menyelesaikan pendaftaran. BKN tidak merilis angka per
        jabatan, jadi pelamar tiap formasi dialokasikan dari total instansi. Estimasi akhir tetap memakai pola CPNS
        2024.
      </p>

      {error ? <p className="error" role="alert">{error}</p> : null}
      {loading && !data ? <p className="muted" role="status">Memuat formasi…</p> : null}

      {data && data.formations.length === 0 ? (
        <div className="empty">
          <p>Tidak ada formasi yang cocok.</p>
          <p className="muted small">Coba kata kunci lain atau hapus filter instansi/jenjang.</p>
        </div>
      ) : null}

      {data && data.formations.length > 0 ? (
        <>
          <div className="formation-grid">
            {data.formations.map((f) => {
              const khusus = f.quota_disabilitas + f.quota_papua + f.quota_cumlaude;
              const badge = demandBadge(f.live_demand ?? f.demand);
              return (
                <article className="formation-card" key={f.id}>
                  <div className="formation-card-top">
                    <span className="formation-agency">{f.agency_short ?? f.agency}</span>
                    <button
                      type="button"
                      className={`star-btn ${shortlistIds.includes(f.id) ? "star-on" : ""}`}
                      aria-label={shortlistIds.includes(f.id) ? "Hapus dari shortlist" : "Simpan ke shortlist"}
                      aria-pressed={shortlistIds.includes(f.id)}
                      onClick={() => toggleShortlist(f.id)}
                    >
                      {shortlistIds.includes(f.id) ? "★" : "☆"}
                    </button>
                  </div>
                  <Link to={`/formasi/${f.id}`} className="formation-title link">
                    {f.title}
                  </Link>
                  {f.code ? <span className="cell-sub">Kode {f.code}</span> : null}
                  <div className="formation-meta">
                    <span>{f.education_level ?? f.education}</span>
                    <span>{f.unit ?? "-"}</span>
                    {f.location ? <span>{f.location}</span> : null}
                  </div>
                  <div className="formation-metrics">
                    <div className="formation-metric">
                      <span className="cell-sub">Kuota umum</span>
                      <span className="cell-strong">{f.quota_umum}</span>
                    </div>
                    <div className="formation-metric">
                      <span className="cell-sub">Khusus</span>
                      <span className="cell-strong">{khusus}</span>
                    </div>
                    <div className="formation-metric">
                      <span className="cell-sub">Total</span>
                      <span className="cell-strong">{f.quota_total}</span>
                    </div>
                  </div>
                  <div className="formation-card-footer">
                    <div>
                      <span className="cell-sub">Gaji / bulan</span>
                      <span className="cell-strong">
                        {f.salary_min
                          ? `${(f.salary_min / 1e6).toFixed(1).replace(".", ",")}–${((f.salary_max ?? f.salary_min) / 1e6).toFixed(1).replace(".", ",")} jt`
                          : "-"}
                      </span>
                    </div>
                    <div>
                      <span className="cell-sub">Peluang saat ini</span>
                      {f.live_odds != null ? (
                        <>
                          <span className="cell-strong">
                            {oddsText(f.live_odds)}{" "}
                            <span className="muted small">· {chanceText(f.live_odds)}</span>
                          </span>
                          <span className="cell-sub">
                            {formatNumber(f.live_applicants ?? 0)} pelamar · {formatNumber(f.live_submitted ?? 0)} submit
                          </span>
                          {badge ? <span className={`badge ${badge.badge}`}>{badge.label}</span> : null}
                        </>
                      ) : (
                        <span>-</span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="pager">
            <span className="muted small">
              Halaman {data.page} dari {data.pages} · {formatNumber(data.total)} formasi
            </span>
            <div className="pager-actions">
              <button
                className="btn btn-sm"
                type="button"
                disabled={data.page <= 1}
                onClick={() => update({ page: String(data.page - 1) })}
              >
                Sebelumnya
              </button>
              <button
                className="btn btn-sm"
                type="button"
                disabled={data.page >= data.pages}
                onClick={() => update({ page: String(data.page + 1) })}
              >
                Berikutnya
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
