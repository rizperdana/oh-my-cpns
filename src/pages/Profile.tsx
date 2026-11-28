import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, errorMessage, formatDuration } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { AttemptSummary, Formation } from "../lib/types";

export default function Profile() {
  const { user, loading, setUser } = useAuth();
  const navigate = useNavigate();
  const [attempts, setAttempts] = useState<AttemptSummary[]>([]);
  const [formation, setFormation] = useState<Formation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) navigate("/masuk", { replace: true });
  }, [user, loading, navigate]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    api<{ attempts: AttemptSummary[] }>("/api/attempts")
      .then((res) => alive && setAttempts(res.attempts))
      .catch((err: Error) => alive && setError(err.message));
    if (user.formationId) {
      api<{ formation: Formation }>(`/api/formations/${user.formationId}`)
        .then((res) => alive && setFormation(res.formation))
        .catch(() => alive && setFormation(null));
    }
    return () => {
      alive = false;
    };
  }, [user]);

  const logout = async () => {
    setBusy(true);
    try {
      await api("/api/auth/logout", { method: "POST", body: JSON.stringify({}) });
      setUser(null);
      navigate("/");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const clearTarget = async () => {
    try {
      await api("/api/me/formation", { method: "PUT", body: JSON.stringify({ formationId: null }) });
      if (user) setUser({ ...user, formationId: null });
      setFormation(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (loading || !user) return <p className="muted">Memuat profil…</p>;

  const ranked = attempts.filter((a) => a.submission === "rank");
  const best = ranked.reduce((max, a) => Math.max(max, a.score ?? 0), 0);

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <h1>{user.displayName || user.username}</h1>
          <p className="muted small">
            @{user.username} · masuk lewat {user.provider === "google" ? "Google" : "username & password"}
          </p>
        </div>
        <div className="page-head-actions">
          <Link to="/latihan" className="btn btn-primary">
            Latihan baru
          </Link>
          <button type="button" className="btn btn-ghost" onClick={logout} disabled={busy}>
            Keluar
          </button>
        </div>
      </header>

      {error ? <p className="error">{error}</p> : null}

      <section className="grid-3">
        <article className="card stat-card">
          <h2>Percobaan</h2>
          <p className="stat-big">{attempts.length}</p>
          <p className="small muted">SKD dan SKB</p>
        </article>
        <article className="card stat-card">
          <h2>Skor peringkat</h2>
          <p className="stat-big">{ranked.length}</p>
          <p className="small muted">dikirim ke papan peringkat</p>
        </article>
        <article className="card stat-card">
          <h2>Skor terbaik</h2>
          <p className="stat-big">{best}</p>
          <p className="small muted">
            <Link to="/peringkat" className="link">
              lihat papan peringkat
            </Link>
          </p>
        </article>
      </section>

      <section className="card">
        <h2>Formasi target</h2>
        {formation ? (
          <>
            <p>
              <Link to={`/formasi/${formation.id}`} className="link">
                {formation.title}
              </Link>{" "}
              — {formation.agency}
            </p>
            <p className="muted small">
              Rumpun SKB: {formation.skbGroupLabel ?? formation.skb_group}. Latihan SKB otomatis memakai rumpun ini.
            </p>
            <div className="row-actions">
              <Link to={`/latihan?mode=skb&formationId=${formation.id}`} className="btn btn-primary btn-sm">
                Latihan SKB formasi ini
              </Link>
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearTarget}>
                Hapus target
              </button>
            </div>
          </>
        ) : (
          <p className="muted small">
            Belum ada formasi target.{" "}
            <Link to="/formasi" className="link">
              Cari formasi
            </Link>{" "}
            lalu tandai sebagai target.
          </p>
        )}
      </section>

      <section className="card">
        <h2>Riwayat latihan</h2>
        {attempts.length === 0 ? (
          <p className="muted small">
            Belum ada riwayat.{" "}
            <Link to="/latihan" className="link">
              Mulai latihan pertama
            </Link>
            .
          </p>
        ) : (
          <div className="table-wrap">
            <table className="table table-tight">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Tes</th>
                  <th>Rumpun</th>
                  <th className="num">Skor</th>
                  <th className="num">Waktu</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <td className="small">{new Date(a.startedAt).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}</td>
                    <td>{a.mode.toUpperCase()}</td>
                    <td className="small">{a.groupLabel ?? "—"}</td>
                    <td className="num cell-strong">
                      {a.score ?? "—"}
                      {a.maxScore ? <span className="muted small"> / {a.maxScore}</span> : null}
                    </td>
                    <td className="num small">{a.durationMs ? formatDuration(a.durationMs) : "—"}</td>
                    <td>
                      {a.flagged ? (
                        <span className="badge badge-cheat">curang</span>
                      ) : a.submission === "rank" ? (
                        <span className="badge badge-clean">peringkat</span>
                      ) : a.finishedAt ? (
                        <span className="badge badge-soft">latihan</span>
                      ) : (
                        <span className="badge badge-soft">berjalan</span>
                      )}
                    </td>
                    <td>
                      {a.finishedAt ? (
                        <Link to={`/ujian/${a.id}`} className="link small">
                          Lihat
                        </Link>
                      ) : (
                        <Link to={`/ujian/${a.id}`} className="link small">
                          Lanjut
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
