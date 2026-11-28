import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, formatNumber } from "../lib/api";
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
    if (sort) search.set("sort", sort);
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
  }, [q, agency, level, group, major, sort, page]);

  const groupOptions = useMemo(() => facets?.groups ?? [], [facets]);
  const activeFilters = [agency, level, group, major].filter(Boolean).length;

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

      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          update({ q: query.trim() });
        }}
      >
        <input
          className="input grow"
          placeholder="Cari jabatan, instansi, jurusan, atau unit…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Kata kunci formasi"
        />
        <select className="input" value={agency} onChange={(e) => update({ agency: e.target.value })} aria-label="Instansi">
          <option value="">Semua instansi</option>
          {facets?.agencies.map((a) => (
            <option key={a.agency} value={a.agency}>
              {a.agency} ({a.n})
            </option>
          ))}
        </select>
        <select className="input" value={level} onChange={(e) => update({ level: e.target.value })} aria-label="Jenjang">
          <option value="">Semua jenjang</option>
          {facets?.levels.map((l) => (
            <option key={l.level} value={l.level}>
              {l.level}
            </option>
          ))}
        </select>
        <select className="input" value={group} onChange={(e) => update({ group: e.target.value })} aria-label="Rumpun SKB">
          <option value="">Semua rumpun SKB</option>
          {groupOptions.map((g) => (
            <option key={g.grp} value={g.grp}>
              {g.label}
            </option>
          ))}
        </select>
        <select className="input" value={major} onChange={(e) => update({ major: e.target.value })} aria-label="Jurusan">
          <option value="">Semua jurusan</option>
          {facets?.majors.map((m) => (
            <option key={m.major} value={m.major}>
              {m.major} ({m.n})
            </option>
          ))}
        </select>
        <select className="input" value={sort} onChange={(e) => update({ sort: e.target.value })} aria-label="Urutkan">
          <option value="quota">Kuota terbanyak</option>
          <option value="agency">Instansi A–Z</option>
          <option value="title">Jabatan A–Z</option>
          <option value="salary">Gaji tertinggi</option>
        </select>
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
      </form>

      {error ? <p className="error">{error}</p> : null}
      {loading && !data ? <p className="muted">Memuat formasi…</p> : null}

      {data && data.formations.length === 0 ? (
        <div className="empty">
          <p>Tidak ada formasi yang cocok.</p>
          <p className="muted small">Coba kata kunci lain atau hapus filter instansi/jenjang.</p>
        </div>
      ) : null}

      {data && data.formations.length > 0 ? (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Instansi</th>
                  <th>Jabatan</th>
                  <th>Jenjang</th>
                  <th>Penempatan</th>
                  <th className="num">Gaji / bulan</th>
                  <th className="num">Umum</th>
                  <th className="num">Khusus</th>
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {data.formations.map((f) => {
                  const khusus = f.quota_disabilitas + f.quota_papua + f.quota_cumlaude;
                  return (
                    <tr key={f.id}>
                      <td>
                        <span className="cell-strong">{f.agency_short ?? f.agency}</span>
                        <span className="cell-sub">{f.agency}</span>
                      </td>
                      <td>
                        <Link to={`/formasi/${f.id}`} className="link">
                          {f.title}
                        </Link>
                        {f.code ? <span className="cell-sub">Kode {f.code}</span> : null}
                      </td>
                      <td>{f.education_level ?? f.education}</td>
                      <td>
                        {f.unit ?? "—"}
                        {f.location ? <span className="cell-sub">{f.location}</span> : null}
                      </td>
                      <td className="num">
                        {f.salary_min
                          ? `${(f.salary_min / 1e6).toFixed(1).replace(".", ",")}–${((f.salary_max ?? f.salary_min) / 1e6).toFixed(1).replace(".", ",")} jt`
                          : "—"}
                      </td>
                      <td className="num">{f.quota_umum}</td>
                      <td className="num">{khusus}</td>
                      <td className="num cell-strong">{f.quota_total}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
