import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatNumber } from "../lib/api";
import type { FlowData, Meta } from "../lib/types";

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

  return (
    <div className="stack-lg">
      <section className="hero">
        <div className="hero-copy">
          <span className="pill">CPNS {flow?.year ?? 2026}</span>
          <h1>
            Siapkan diri untuk CPNS — <span className="accent">formasi, alur, dan latihan</span> di satu tempat.
          </h1>
          <p className="lead">
            {flow?.summary ??
              "Cari formasi dari pengumuman resmi instansi, pahami setiap tahap seleksi, lalu latihan SKD dan SKB sesuai formasi yang Anda incar."}
          </p>
          <div className="hero-actions">
            <Link to="/latihan" className="btn btn-primary">
              Mulai latihan
            </Link>
            <Link to="/formasi" className="btn">Cari formasi</Link>
            <Link to="/alur" className="btn btn-ghost">Lihat alur seleksi</Link>
          </div>
        </div>
        <div className="hero-card">
          <h2>Isi bank soal</h2>
          <dl className="stat-grid">
            <div>
              <dt>TWK</dt>
              <dd>{formatNumber(meta?.banks.twk ?? 0)}</dd>
            </div>
            <div>
              <dt>TIU</dt>
              <dd>{formatNumber(meta?.banks.tiu ?? 0)}</dd>
            </div>
            <div>
              <dt>TKP</dt>
              <dd>{formatNumber(meta?.banks.tkp ?? 0)}</dd>
            </div>
            <div>
              <dt>SKB</dt>
              <dd>{formatNumber(skbTotal)}</dd>
            </div>
          </dl>
          <p className="muted small">
            {formatNumber(skdTotal)} soal SKD · {meta?.banks.skb.length ?? 0} rumpun SKB
          </p>
          {error ? <p className="error small">{error}</p> : null}
        </div>
      </section>

      <section className="cards">
        <article className="card">
          <h2>1. Temukan formasi</h2>
          <p>
            Semua formasi dari PDF resmi instansi, lengkap dengan kualifikasi pendidikan, unit penempatan, dan kuota
            umum/disabilitas/putra-putri Papua/cum laude.
          </p>
          <Link to="/formasi" className="link">
            Telusuri formasi →
          </Link>
        </article>
        <article className="card">
          <h2>2. Pahami alurnya</h2>
          <p>
            Sepuluh tahap dari pembuatan akun SSCASN sampai pengangkatan PNS, termasuk jadwal, dokumen yang harus
            disiapkan, dan jebakan yang membuat pelamar gugur.
          </p>
          <Link to="/alur" className="link">
            Baca alur CPNS →
          </Link>
        </article>
        <article className="card">
          <h2>3. Latihan dan bersaing</h2>
          <p>
            Simulasi SKD 110 soal 100 menit dan SKB 40 soal sesuai rumpun formasi. Skor bisa disimpan sebagai skor
            peringkat atau sekadar latihan pribadi.
          </p>
          <Link to="/peringkat" className="link">
            Lihat papan peringkat →
          </Link>
        </article>
      </section>

      <section className="callout">
        <h2>Cara skor dihitung</h2>
        <ul className="list">
          <li>SKD: TWK 30 soal, TIU 35 soal, TKP 45 soal, total 100 menit. Ambang batas umum TWK 65, TIU 80, TKP 166.</li>
          <li>SKB: 40 soal sesuai rumpun jabatan, 60 menit.</li>
          <li>Nilai akhir seleksi nasional memakai bobot 40% SKD dan 60% SKB.</li>
          <li>Latihan ini bukan tes resmi — gunanya mengukur kesiapan, bukan menggantikan CAT BKN.</li>
        </ul>
      </section>
    </div>
  );
}
