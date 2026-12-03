import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatDuration } from "../lib/api";
import type { LeaderRow, Meta, Mode } from "../lib/types";

export default function Leaderboard() {
  const [mode, setMode] = useState<Mode>("skd");
  const [group, setGroup] = useState("");
  const [rows, setRows] = useState<LeaderRow[]>([]);
  const [groups, setGroups] = useState<{ key: string; label: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Meta>("/api/meta")
      .then((meta) => setGroups(meta.skbGroups))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const search = new URLSearchParams({ mode });
    if (mode === "skb" && group) search.set("group", group);
    api<{ rows: LeaderRow[] }>(`/api/leaderboard?${search}`)
      .then((res) => {
        if (!alive) return;
        setRows(res.rows);
        setError(null);
      })
      .catch((err: Error) => alive && setError(err.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [mode, group]);

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <h1>Papan peringkat</h1>
          <p className="muted">
            Hanya skor yang dikirim sebagai peringkat dan tanpa tanda curang. Urutan: skor tertinggi, lalu waktu
            tercepat.
          </p>
        </div>
      </header>

      <div className="tabs" role="tablist">
        <button type="button" className={mode === "skd" ? "tab active" : "tab"} onClick={() => setMode("skd")}>
          SKD
        </button>
        <button type="button" className={mode === "skb" ? "tab active" : "tab"} onClick={() => setMode("skb")}>
          SKB
        </button>
        {mode === "skb" ? (
          <select className="input input-inline" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Rumpun SKB">
            <option value="">Semua rumpun</option>
            {groups.map((g) => (
              <option key={g.key} value={g.key}>
                {g.label}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {error ? <p className="error">{error}</p> : null}
      {loading ? <p className="muted">Memuat peringkat…</p> : null}

      {!loading && rows.length === 0 ? (
        <div className="empty">
          <p>Belum ada skor peringkat di kategori ini.</p>
          <p className="small muted">
            Jadilah yang pertama,{" "}
            <Link to="/latihan" className="link">
              mulai latihan
            </Link>
            .
          </p>
        </div>
      ) : null}

      {rows.length > 0 ? (
        <div className="table-wrap">
          <table className="table table-wide table-stack leaderboard">
            <thead>
              <tr>
                <th className="num" scope="col">#</th>
                <th scope="col">Peserta</th>
                <th scope="col">Formasi</th>
                {mode === "skb" ? <th scope="col">Rumpun</th> : null}
                <th className="num" scope="col">Skor</th>
                <th className="num" scope="col">Waktu</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="num" data-label="#">{row.rank}</td>
                  <td data-label="Peserta">
                    <span className="cell-strong">{row.display_name || row.username}</span>
                    <span className="cell-sub">@{row.username}</span>
                  </td>
                  <td data-label="Formasi">
                    {row.title ? <span className="cell-strong">{row.title}</span> : <span className="muted">-</span>}
                    {row.agency ? <span className="cell-sub">{row.agency}</span> : null}
                  </td>
                  {mode === "skb" ? <td data-label="Rumpun">{row.groupLabel ?? "-"}</td> : null}
                  <td className="num cell-strong" data-label="Skor">
                    {row.score} <span className="muted small">/ {row.max_score}</span>
                  </td>
                  <td className="num small" data-label="Waktu">{formatDuration(row.duration_ms)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
