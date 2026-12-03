import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatNumber } from "../lib/api";
import { oddsText } from "../lib/demand";
import type { FlowData, Meta } from "../lib/types";
import StudyIllustration from "../components/StudyIllustration";

export default function Home() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [flow, setFlow] = useState<FlowData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([api<Meta>("/api/meta"), api<FlowData>("/api/flow")])
      .then(([m, f]) => {
        if (!alive) return;
        setMeta(m);
        setFlow(f);
      })
      .catch((err: Error) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, []);

  const skdTotal = meta ? meta.banks.twk + meta.banks.tiu + meta.banks.tkp : 0;
  const skbTotal = meta ? meta.banks.skb.reduce((sum, g) => sum + (g.count ?? 0), 0) : 0;
  const format = flow?.rules.skdFormat;
  const weights = flow?.rules.weights;

  return (
    <div className="stack-lg">
      <section className="welcome-hero">
        <div className="welcome-copy">
          <span className="eyebrow">CPNS {flow?.year ?? 2026}</span>
          <h1>Langkah kecil hari ini. Peluang besar nanti.</h1>
          <p className="lead">
            {flow?.summary ??
              "Temukan formasi yang cocok, pahami alur seleksinya, lalu berlatih dengan tenang. Semua dalam satu tempat yang mudah dibaca."}
          </p>
          <div className="hero-actions">
            <Link to="/formasi" className="btn btn-primary btn-lg">
              Cari formasi
            </Link>
            <Link to="/latihan" className="btn btn-lg">
              Mulai latihan
            </Link>
            <Link to="/dril" className="btn btn-ghost btn-lg">
              Dril cepat 10 soal
            </Link>
          </div>
          <p className="hero-note">Gratis dan bisa dimulai tanpa akun. Papan peringkat sepenuhnya opsional.</p>
        </div>
        <div className="welcome-art">
          <div className="illustration-float">
            <StudyIllustration className="study-illustration" />
          </div>
        </div>
      </section>

      {meta?.live ? (
        <Link to="/formasi" className="live-callout">
          <span className="pill pill-live">Live BKN</span>
          <span>
            <strong>{formatNumber(meta.live.totals.registered)}</strong> pelamar ·{" "}
            <strong>{formatNumber(meta.live.totals.submitted)}</strong> submit
          </span>
          <span className="muted small">
            rasio nasional {oddsText(meta.live.quota.published / meta.live.totals.registered)}
          </span>
          <span className="live-callout-cta">Cek peluang formasi →</span>
        </Link>
      ) : null}

      <dl className="overview-grid">
        <div className="overview-item">
          <dt>Bank soal TWK</dt>
          <dd>
            {formatNumber(meta?.banks.twk ?? 0)}
            <span>Wawasan kebangsaan</span>
          </dd>
        </div>
        <div className="overview-item">
          <dt>Bank soal TIU</dt>
          <dd>
            {formatNumber(meta?.banks.tiu ?? 0)}
            <span>Logika dan numerik</span>
          </dd>
        </div>
        <div className="overview-item">
          <dt>Bank soal TKP</dt>
          <dd>
            {formatNumber(meta?.banks.tkp ?? 0)}
            <span>Karakteristik pribadi</span>
          </dd>
        </div>
        <div className="overview-item">
          <dt>Bank soal SKB</dt>
          <dd>
            {formatNumber(skbTotal)}
            <span>
              {formatNumber(skdTotal)} soal SKD · {meta?.banks.skb.length ?? 0} rumpun SKB
            </span>
          </dd>
        </div>
      </dl>
      {error ? (
        <p className="error" role="alert">
          Data bank soal belum bisa dimuat: {error}. Anda tetap bisa menjelajah formasi dan alur.
        </p>
      ) : null}

      <section>
        <div className="section-heading">
          <div>
            <h2>Tiga langkah, tanpa bingung</h2>
            <p>Mulai dari mana saja. Setiap langkah berdiri sendiri.</p>
          </div>
        </div>
        <div className="journey-grid">
          <article className="journey-card">
            <span className="journey-number" aria-hidden="true">01</span>
            <h3>Temukan formasi</h3>
            <p>
              Telusuri formasi dari pengumuman resmi: kualifikasi pendidikan, unit penempatan, kuota
              umum/disabilitas/Papua/cum laude, hingga estimasi pelamar per kursi.
            </p>
            <Link to="/formasi" className="link">
              Telusuri formasi →
            </Link>
          </article>
          <article className="journey-card">
            <span className="journey-number" aria-hidden="true">02</span>
            <h3>Pahami alurnya</h3>
            <p>
              Sepuluh tahap dari akun SSCASN sampai pengangkatan PNS, lengkap dengan jadwal, dokumen
              yang perlu disiapkan, dan hal kecil yang sering membuat pelamar gugur.
            </p>
            <Link to="/alur" className="link">
              Baca alur CPNS →
            </Link>
          </article>
          <article className="journey-card">
            <span className="journey-number" aria-hidden="true">03</span>
            <h3>Latih dan ukur diri</h3>
            <p>
              Simulasi SKD {format?.questions ?? 110} soal {format?.minutes ?? 100} menit dan SKB 40 soal sesuai
              rumpun formasi. Simpan sebagai latihan pribadi atau ikut papan peringkat.
            </p>
            <Link to="/peringkat" className="link">
              Lihat papan peringkat →
            </Link>
          </article>
        </div>
      </section>

      <section className="practice-overview">
        <div className="practice-summary">
          <span className="eyebrow">Ambang batas SKD</span>
          <h2>Kenali target sebelum berlatih</h2>
          <p>
            Nilai akhir seleksi nasional memakai bobot {weights ? `${weights.skd}% SKD dan ${weights.skb}% SKB` : "40% SKD dan 60% SKB"}.
            Latihan di sini membantu mengukur kesiapan, bukan menggantikan CAT BKN.
          </p>
          <Link to="/latihan" className="btn btn-primary">
            Mulai simulasi SKD
          </Link>
        </div>
        <div className="skd-breakdown">
          <div className="skd-part">
            <h3>TWK</h3>
            <strong>65</strong>
            <p>
              {format?.twk ?? 30} soal · ambang batas
            </p>
          </div>
          <div className="skd-part">
            <h3>TIU</h3>
            <strong>80</strong>
            <p>
              {format?.tiu ?? 35} soal · ambang batas
            </p>
          </div>
          <div className="skd-part">
            <h3>TKP</h3>
            <strong>166</strong>
            <p>
              {format?.tkp ?? 45} soal · ambang batas
            </p>
          </div>
        </div>
      </section>

      <section className="home-bottom">
        <h2>Belum yakin harus mulai dari mana?</h2>
        <p>
          Coba 10 soal singkat dulu. Tanpa timer panjang, tanpa komitmen — cukup untuk merasakan bentuk
          soalnya.
        </p>
        <Link to="/dril" className="btn">
          Coba dril cepat
        </Link>
      </section>
    </div>
  );
}
