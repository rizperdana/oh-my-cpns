import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, errorMessage, formatDuration } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { AttemptSummary, Formation, Progress } from "../lib/types";

export default function Profile() {
  const { user, loading, setUser } = useAuth();
  const navigate = useNavigate();
  const [attempts, setAttempts] = useState<AttemptSummary[]>([]);
  const [formation, setFormation] = useState<Formation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pwCurrent, setPwCurrent] = useState("");
  const [pwNext, setPwNext] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwNotice, setPwNotice] = useState<string | null>(null);
  const [confirmName, setConfirmName] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [dangerBusy, setDangerBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);

  useEffect(() => {
    if (!loading && !user) navigate("/masuk", { replace: true });
  }, [user, loading, navigate]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    Promise.all([
      api<{ attempts: AttemptSummary[] }>("/api/attempts"),
      api<{ progress: Progress }>("/api/progress").catch(() => null),
    ])
      .then(([res, prog]) => {
        if (!alive) return;
        setAttempts(res.attempts);
        if (prog) setProgress(prog.progress);
      })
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

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pwBusy || !pwCurrent || !pwNext) return;
    setPwBusy(true);
    setPwNotice(null);
    try {
      await api("/api/auth/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: pwCurrent, newPassword: pwNext }),
      });
      setPwCurrent("");
      setPwNext("");
      setPwNotice("Password diperbarui. Sesi di perangkat lain sudah dikeluarkan.");
    } catch (err) {
      setPwNotice(errorMessage(err));
    } finally {
      setPwBusy(false);
    }
  };

  const deleteAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    if (dangerBusy || confirmName.trim().toLowerCase() !== user.username) return;
    setDangerBusy(true);
    try {
      await api("/api/auth/account", {
        method: "DELETE",
        body: JSON.stringify({ confirm: confirmName, password: confirmPw }),
      });
      setUser(null);
      navigate("/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDangerBusy(false);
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

      {progress ? (
        <section className="card readiness">
          <div className="row-between">
            <h2>Peta kesiapan SKD</h2>
            <span className={`stamp-verdict${progress.ready ? " stamp-verdict-pass" : ""}`}>
              {progress.ready ? "Semua ambang terlewati" : "Belum semua ambang"}
            </span>
          </div>
          <p className="muted small">
            Skor terbaik tiap subtes dibandingkan ambang batas resmi (TWK 65, TIU 80, TKP 166, total 311). Bar
            menunjukkan posisi terbaik Anda; tanda pada bar adalah ambang lolos.
          </p>
          <ul className="meters">
            {(["TWK", "TIU", "TKP"] as const).map((key) => {
              const k = key.toLowerCase() as "twk" | "tiu" | "tkp";
              const value = progress.best[k];
              const threshold = progress.threshold[k];
              const max = key === "TWK" ? 150 : key === "TIU" ? 175 : 225;
              return (
                <li key={key}>
                  <span className="meter-label">{key}</span>
                  <span className="meter-bar" role="img" aria-label={`${key} ${value} dari ambang ${threshold}`}>
                    <span className="meter-fill" style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
                    <span className="meter-mark" style={{ left: `${(threshold / max) * 100}%` }} />
                  </span>
                  <span className="meter-value small">
                    {value}
                    <span className="muted"> / ambang {threshold}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="small">
            Rentetan latihan: <strong>{progress.streak.current} hari</strong>
            {progress.streak.best > 1 ? <span className="muted"> · terpanjang {progress.streak.best} hari</span> : null}
          </p>
          {progress.weakest ? (
            <p className="small">
              Fokus berikutnya: <strong>{progress.weakest}</strong> masih di bawah ambang.{" "}
              <Link to={`/dril?section=${progress.weakest}`} className="link">
                Dril {progress.weakest} sekarang
              </Link>
            </p>
          ) : progress.attempts > 0 ? (
            <p className="small muted">Semua subtes sudah di atas ambang pada latihan terbaik Anda.</p>
          ) : (
            <p className="muted small">
              Belum ada data. Selesaikan satu latihan SKD untuk melihat peta kesiapan.{" "}
              <Link to="/latihan" className="link">
                Mulai SKD
              </Link>
            </p>
          )}
          {progress.topics.length > 0 ? (
            <>
              <h3 className="small-heading">Topik paling lemah</h3>
              <div className="table-wrap">
                <table className="table table-tight table-stack">
                  <thead>
                    <tr>
                      <th scope="col">Topik</th>
                      <th scope="col">Subtes</th>
                      <th className="num" scope="col">Akurasi</th>
                      <th className="num" scope="col">Soal</th>
                      <th scope="col"><span className="sr-only">Aksi</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {progress.topics.slice(0, 5).map((t) => (
                      <tr key={`${t.section}-${t.topic}`}>
                        <td data-label="Topik">{t.topic}</td>
                        <td className="small muted" data-label="Subtes">{t.section}</td>
                        <td className="num" data-label="Akurasi">{t.accuracy}%</td>
                        <td className="num small muted" data-label="Soal">{t.answered}</td>
                        <td className="num" data-label="Aksi">
                          <Link
                            to={`/dril?section=${t.section}&topic=${encodeURIComponent(t.topic)}`}
                            className="link small"
                          >
                            Dril
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted small">
                Akurasi dihitung dari skor per soal (TKP memakai bobot), minimal tiga soal terjawab.
              </p>
            </>
          ) : null}
        </section>
      ) : null}

      <section className="card">
        <h2>Formasi target</h2>
        {formation ? (
          <>
            <p>
              <Link to={`/formasi/${formation.id}`} className="link">
                {formation.title}
              </Link>{" "}
              ({formation.agency})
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
            <table className="table table-tight table-wide table-stack">
              <thead>
                <tr>
                  <th scope="col">Tanggal</th>
                  <th scope="col">Tes</th>
                  <th scope="col">Rumpun</th>
                  <th className="num" scope="col">Skor</th>
                  <th className="num" scope="col">Waktu</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">Aksi</span></th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <td className="small" data-label="Tanggal">{new Date(a.startedAt).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}</td>
                    <td data-label="Tes">{a.mode.toUpperCase()}</td>
                    <td className="small" data-label="Rumpun">{a.groupLabel ?? "-"}</td>
                    <td className="num cell-strong" data-label="Skor">
                      {a.score ?? "-"}
                      {a.maxScore ? <span className="muted small"> / {a.maxScore}</span> : null}
                    </td>
                    <td className="num small" data-label="Waktu">{a.durationMs ? formatDuration(a.durationMs) : "-"}</td>
                    <td data-label="Status">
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
                    <td data-label="Aksi">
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

      <section className="card">
        <h2>Keamanan akun</h2>
        {user.provider === "local" ? (
          <form onSubmit={changePassword} className="stack">
            <div className="field">
              <label htmlFor="pw-current">Password saat ini</label>
              <input
                id="pw-current"
                className="input"
                type="password"
                autoComplete="current-password"
                value={pwCurrent}
                onChange={(e) => setPwCurrent(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="pw-next">Password baru</label>
              <input
                id="pw-next"
                className="input"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={pwNext}
                onChange={(e) => setPwNext(e.target.value)}
                required
              />
              <p className="hint">Minimal 8 karakter. Semua sesi lain otomatis dikeluarkan.</p>
            </div>
            <div>
              <button className="btn btn-primary" type="submit" disabled={pwBusy}>
                {pwBusy ? "Menyimpan…" : "Ganti password"}
              </button>
            </div>
            {pwNotice ? (
              <p className="small" role="status">
                {pwNotice}
              </p>
            ) : null}
          </form>
        ) : (
          <p className="muted small">Akun ini masuk lewat Google; password dikelola di akun Google Anda.</p>
        )}
      </section>

      <section className="card card-danger">
        <h2>Hapus akun</h2>
        <p className="muted small">
          Menghapus akun juga menghapus seluruh riwayat latihan dan skor peringkat. Tindakan ini permanen.
        </p>
        <form onSubmit={deleteAccount} className="stack">
          <div className="field">
            <label htmlFor="confirm-name">Ketik @{user.username} untuk konfirmasi</label>
            <input
              id="confirm-name"
              className="input"
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              autoComplete="off"
              required
            />
          </div>
          {user.provider === "local" ? (
            <div className="field">
              <label htmlFor="confirm-pw">Password</label>
              <input
                id="confirm-pw"
                className="input"
                type="password"
                autoComplete="current-password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                required
              />
            </div>
          ) : null}
          <div>
            <button
              className="btn btn-danger"
              type="submit"
              disabled={dangerBusy || confirmName.trim().toLowerCase() !== user.username}
            >
              {dangerBusy ? "Menghapus…" : "Hapus akun permanen"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
