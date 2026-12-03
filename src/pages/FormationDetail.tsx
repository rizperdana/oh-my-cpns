import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, formatNumber } from "../lib/api";
import { useAuth } from "../lib/auth";
import { chanceText, demandBadge, oddsText } from "../lib/demand";
import type { Formation } from "../lib/types";

export default function FormationDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, setUser } = useAuth();
  const [formation, setFormation] = useState<Formation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    api<{ formation: Formation }>(`/api/formations/${id}`)
      .then((res) => alive && setFormation(res.formation))
      .catch((err: Error) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, [id]);

  const markAsTarget = async () => {
    if (!user || !formation) return;
    setSaving(true);
    try {
      await api("/api/me/formation", {
        method: "PUT",
        body: JSON.stringify({ formationId: formation.id }),
      });
      setUser({ ...user, formationId: formation.id });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (error) return <p className="error">{error}</p>;
  if (!formation) return <p className="muted">Memuat formasi…</p>;

  const isTarget = user?.formationId === formation.id;

  /** Kembali ke daftar dengan filter yang tadi dipakai, bukan daftar kosong. */
  const back = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate("/formasi");
  };

  return (
    <div className="stack-lg">
      <nav className="crumbs small muted">
        <button type="button" className="btn-link" onClick={back}>
          ← Hasil filter
        </button>{" "}
        / <Link to="/formasi" className="link">Formasi</Link> /{" "}
        {formation.agency_short ?? formation.agency}
      </nav>

      <header className="page-head">
        <div>
          <span className="pill">{formation.agency_short ?? formation.agency}</span>
          <h1>{formation.title}</h1>
          <p className="muted">
            {formation.code ? `Kode ${formation.code} · ` : ""}
            {formation.education_level ?? "Jenjang tidak dicantumkan"}
            {formation.unit ? ` · ${formation.unit}` : ""}
          </p>
        </div>
        <div className="page-head-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate(`/latihan?mode=skb&formationId=${formation.id}`)}
          >
            Latihan SKB formasi ini
          </button>
          {user ? (
            <button type="button" className="btn" onClick={markAsTarget} disabled={saving || isTarget}>
              {isTarget ? "Sudah jadi formasi target" : saving ? "Menyimpan…" : "Jadikan formasi target"}
            </button>
          ) : (
            <Link to="/masuk" className="btn btn-ghost">
              Masuk untuk menyimpan
            </Link>
          )}
        </div>
      </header>

      <section className="grid-2">
        <article className="card">
          <h2>Kuota</h2>
          <dl className="kv">
            <div>
              <dt>Umum</dt>
              <dd>{formation.quota_umum}</dd>
            </div>
            <div>
              <dt>Disabilitas</dt>
              <dd>{formation.quota_disabilitas}</dd>
            </div>
            <div>
              <dt>Putra/putri Papua</dt>
              <dd>{formation.quota_papua}</dd>
            </div>
            <div>
              <dt>Cum laude</dt>
              <dd>{formation.quota_cumlaude}</dd>
            </div>
            <div className="kv-total">
              <dt>Total kebutuhan</dt>
              <dd>{formation.quota_total}</dd>
            </div>
          </dl>
        </article>

        <article className="card">
          <h2>Rincian</h2>
          <dl className="kv">
            <div>
              <dt>Instansi</dt>
              <dd>{formation.agency}</dd>
            </div>
            <div>
              <dt>Kualifikasi pendidikan</dt>
              <dd>{formation.education || "-"}</dd>
            </div>
            <div>
              <dt>Unit penempatan</dt>
              <dd>{formation.unit ?? "-"}</dd>
            </div>
            <div>
              <dt>Lokasi</dt>
              <dd>{formation.location ?? "-"}</dd>
            </div>
            <div>
              <dt>Rumpun SKB</dt>
              <dd>{formation.skbGroupLabel ?? formation.skb_group}</dd>
            </div>

            {formation.salary_min ? (
              <div>
                <dt>Gaji</dt>
                <dd>
                  Rp{formatNumber(formation.salary_min)}-Rp
                  {formatNumber(formation.salary_max ?? formation.salary_min)} per bulan
                </dd>
              </div>
            ) : null}
            {formation.usia_min ? (
              <div>
                <dt>Batas usia</dt>
                <dd>
                  {formation.usia_min}-{formation.usia_max} tahun
                </dd>
              </div>
            ) : null}
            {formation.jenis_formasi ? (
              <div>
                <dt>Jenis formasi</dt>
                <dd>{formation.jenis_formasi}</dd>
              </div>
            ) : null}
            {formation.pdf ? (
              <div>
                <dt>Sumber</dt>
                <dd className="small">
                  {formation.pdf}
                  {formation.page ? `, hal. ${formation.page}` : ""}
                </dd>
              </div>
            ) : null}
          </dl>
        </article>
      </section>


      {formation.live_odds != null ? (
        <section className="card live-card">
          <div className="row-between">
            <h2>Peluang saat ini</h2>
            <span className="pill pill-soft">BKN · 1 Des 2026</span>
          </div>
          <div className="live-metrics">
            <div>
              <span>Pelamar</span>
              <strong>{formatNumber(formation.live_applicants ?? 0)}</strong>
              <small>sudah pilih formasi</small>
            </div>
            <div>
              <span>Submit</span>
              <strong>{formatNumber(formation.live_submitted ?? 0)}</strong>
              <small>selesai daftar</small>
            </div>
            <div>
              <span>Rasio kursi : pelamar</span>
              <strong>{oddsText(formation.live_odds)}</strong>
              <small>{demandBadge(formation.live_demand)?.label ?? "-"}</small>
            </div>
            <div>
              <span>Perkiraan lolos</span>
              <strong>{chanceText(formation.live_odds)}</strong>
              <small>jika semua pelamar bersaing</small>
            </div>
          </div>
          <p className="muted small">
            BKN hanya merilis total per instansi, jadi angka formasi ini dialokasikan proporsional dari pola pelamar
            2024 dalam instansi yang sama. Angka bergerak sampai pendaftaran tutup 21 Desember 2026.
            {formation.live_submitted_odds != null
              ? ` Jika hanya pelamar yang sudah submit, rasionya ${oddsText(formation.live_submitted_odds)}.`
              : ""}
          </p>
        </section>
      ) : null}
      {formation.est_applicants != null ? (
        <section className="card">
          <h2>Proyeksi akhir (pola 2024)</h2>
          <dl className="kv">
            <div>
              <dt>Estimasi pelamar</dt>
              <dd>
                ±{formatNumber(formation.est_applicants)}
                {formation.est_low != null && formation.est_high != null
                  ? ` (rentang ${formatNumber(formation.est_low)}–${formatNumber(formation.est_high)})`
                  : ""}
              </dd>
            </div>
            <div>
              <dt>Peluang per kursi</dt>
              <dd>{oddsText(formation.odds)}</dd>
            </div>
            <div>
              <dt>Tekanan pelamar</dt>
              <dd>{demandBadge(formation.demand)?.label ?? "-"}</dd>
            </div>
          </dl>
          <p className="muted small">
            Estimasi dari pola pelamar CPNS 2024 (3,03 juta pelamar Memenuhi Syarat) untuk jenjang,
            rumpun SKB, dan instansi yang sama. Bukan angka resmi 2026; pakai rentangnya, bukan titiknya.
          </p>
        </section>
      ) : null}

      {formation.jobdesc ? (
        <section className="card">
          <h2>Uraian tugas</h2>
          <p>{formation.jobdesc}</p>
        </section>
      ) : null}

      {formation.requirements.length > 0 ? (
        <section className="card">
          <h2>Dokumen dan persyaratan</h2>
          <ul className="list">
            {formation.requirements.map((req) => (
              <li key={req}>{req}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="callout">
        <h2>Sebelum melamar</h2>
        <ul className="list">
          <li>Cocokkan jurusan Anda dengan daftar kualifikasi pendidikan di pengumuman resmi instansi; bukan hanya nama jenjang.</li>
          <li>Formasi cum laude mensyaratkan predikat pujian dan akreditasi program studi A/unggul.</li>
          <li>Formasi khusus punya dokumen tambahan: surat keterangan dokter, video aktivitas, atau surat keterangan kepala daerah.</li>
          <li>Latihan SKB di sini memakai rumpun <strong>{formation.skbGroupLabel ?? formation.skb_group}</strong>, bukan soal resmi instansi.</li>
        </ul>
      </section>
    </div>
  );
}
