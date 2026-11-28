import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, errorMessage, formatNumber } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { CreatedAttempt, Formation, Meta, Mode } from "../lib/types";

export default function Practice() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [mode, setMode] = useState<Mode>(params.get("mode") === "skb" ? "skb" : "skd");
  const [groupKey, setGroupKey] = useState(params.get("group") ?? "");
  const [formationId, setFormationId] = useState(params.get("formationId") ?? user?.formationId ?? "");
  const [formation, setFormation] = useState<Formation | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Meta>("/api/meta").then(setMeta).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!formationId) {
      setFormation(null);
      return;
    }
    let alive = true;
    api<{ formation: Formation }>(`/api/formations/${formationId}`)
      .then((res) => {
        if (!alive) return;
        setFormation(res.formation);
        setGroupKey(res.formation.skb_group);
      })
      .catch(() => alive && setFormation(null));
    return () => {
      alive = false;
    };
  }, [formationId]);

  const start = async () => {
    setStarting(true);
    setError(null);
    try {
      const body: Record<string, string> = { mode };
      if (mode === "skb") {
        if (formationId) body.formationId = formationId;
        else if (groupKey) body.groupKey = groupKey;
      }
      const res = await api<{ attempt: CreatedAttempt }>("/api/attempts", {
        method: "POST",
        body: JSON.stringify(body),
      });
      navigate(`/ujian/${res.attempt.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setStarting(false);
    }
  };

  const skbGroups = meta?.skbGroups ?? [];

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <h1>Mulai latihan</h1>
          <p className="muted">
            Pilih jenis tes. SKD memberi simulasi penuh 110 soal; SKB mengikuti rumpun jabatan formasi Anda.
          </p>
        </div>
      </header>

      <section className="mode-picker">
        <button
          type="button"
          className={mode === "skd" ? "mode-card active" : "mode-card"}
          onClick={() => setMode("skd")}
        >
          <h2>SKD</h2>
          <p className="small muted">
            TWK {meta?.banks.twk ?? 0} · TIU {meta?.banks.tiu ?? 0} · TKP {meta?.banks.tkp ?? 0} soal
          </p>
          <p className="small">110 soal / 100 menit. Ambang batas dihitung otomatis.</p>
        </button>
        <button
          type="button"
          className={mode === "skb" ? "mode-card active" : "mode-card"}
          onClick={() => setMode("skb")}
        >
          <h2>SKB</h2>
          <p className="small muted">{meta?.banks.skb.length ?? 0} rumpun jabatan</p>
          <p className="small">40 soal: 30 rumpun jabatan + 10 lintas rumpun, 60 menit.</p>
        </button>
      </section>

      {mode === "skb" ? (
        <section className="card">
          <h2>Formasi dan rumpun SKB</h2>
          <div className="field">
            <label htmlFor="formation-id">ID atau tautan formasi (opsional)</label>
            <input
              id="formation-id"
              className="input"
              placeholder="Tempel id formasi dari halaman formasi"
              value={formationId}
              onChange={(e) => setFormationId(e.target.value.trim())}
            />
            {formation ? (
              <p className="small muted">
                Formasi terpilih: <strong>{formation.title}</strong> — {formation.agency}
              </p>
            ) : formationId ? (
              <p className="small muted">Formasi tidak ditemukan; rumpun dipilih manual di bawah.</p>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="group">Rumpun SKB</label>
            <select
              id="group"
              className="input"
              value={groupKey}
              onChange={(e) => setGroupKey(e.target.value)}
              disabled={Boolean(formation)}
            >
              <option value="">Otomatis (Administrasi)</option>
              {skbGroups.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                  {g.count ? ` — ${formatNumber(g.count)} soal` : ""}
                </option>
              ))}
            </select>
            {formation ? <p className="small muted">Rumpun dikunci mengikuti formasi terpilih.</p> : null}
          </div>

          <p className="small muted">
            Belum memilih formasi?{" "}
            <Link to="/formasi" className="link">
              telusuri daftar formasi
            </Link>
            .
          </p>
        </section>
      ) : null}

      <section className="card">
        <h2>Aturan saat ujian</h2>
        <ul className="list">
          <li>Timer berjalan sejak soal dimuat dan tidak bisa dijeda.</li>
          <li>Berpindah tab, menempel teks, atau keluar layar penuh tercatat sebagai sinyal kecurangan.</li>
          <li>Setelah selesai Anda memilih: kirim sebagai <strong>skor peringkat</strong> (butuh akun) atau simpan sebagai latihan pribadi.</li>
          <li>Hasil tetap ditampilkan penuh, termasuk pembahasan tiap soal.</li>
        </ul>
        {error ? <p className="error">{error}</p> : null}
        <button type="button" className="btn btn-primary btn-lg" onClick={start} disabled={starting}>
          {starting ? "Menyiapkan soal…" : `Mulai ${mode.toUpperCase()}`}
        </button>
      </section>
    </div>
  );
}
