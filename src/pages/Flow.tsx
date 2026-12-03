import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { FlowData } from "../lib/types";

export default function Flow() {
  const [flow, setFlow] = useState<FlowData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<FlowData>("/api/flow")
      .then((data) => alive && setFlow(data))
      .catch((err: Error) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!flow) return <p className="muted">Memuat alur seleksi…</p>;

  const { weights, thresholds, skdFormat, rankingRule, requirements } = flow.rules;
  const umum = thresholds.umum ?? {};
  const cumlaude = thresholds.cumlaude ?? {};
  const disabilitas = thresholds.disabilitas_papua ?? {};

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="pill">CPNS {flow.year}</span>
          <h1>Alur lengkap CPNS sampai diangkat PNS</h1>
          <p className="muted">{flow.summary}</p>
        </div>
        <div className="page-head-actions">
          <a className="btn btn-primary" href={flow.portal} target="_blank" rel="noreferrer">
            Portal SSCASN
          </a>
        </div>
      </header>

      <section className="timeline">
        {flow.stages.map((stage) => (
          <article key={stage.key} className="timeline-item">
            <div className="timeline-marker">{stage.n}</div>
            <div className="timeline-body card">
              <header className="timeline-head">
                <h2>{stage.title}</h2>
                <span className="pill pill-soft">{stage.window}</span>
              </header>
              <p>{stage.what}</p>
              {stage.tips.length ? (
                <div>
                  <h3 className="small-heading">Yang sering bikin gagal</h3>
                  <ul className="list">
                    {stage.tips.map((tip) => (
                      <li key={tip}>{tip}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {stage.docs.length ? (
                <div>
                  <h3 className="small-heading">Dokumen</h3>
                  <div className="chips">
                    {stage.docs.map((doc) => (
                      <span key={doc} className="chip">
                        {doc}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </article>
        ))}
      </section>

      <section className="grid-2">
        <article className="card">
          <h2>Format dan ambang batas SKD</h2>
          <p className="muted small">
            {skdFormat.questions} soal / {skdFormat.minutes} menit (TWK {skdFormat.twk}, TIU {skdFormat.tiu}, TKP{" "}
            {skdFormat.tkp}).
          </p>
          <div className="table-wrap">
            <table className="table table-tight table-stack">
              <thead>
                <tr>
                  <th scope="col">Formasi</th>
                  <th className="num" scope="col">TWK</th>
                  <th className="num" scope="col">TIU</th>
                  <th className="num" scope="col">TKP</th>
                  <th className="num" scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td data-label="Formasi">Umum</td>
                  <td className="num" data-label="TWK">{umum.twk ?? "-"}</td>
                  <td className="num" data-label="TIU">{umum.tiu ?? "-"}</td>
                  <td className="num" data-label="TKP">{umum.tkp ?? "-"}</td>
                  <td className="num" data-label="Total">-</td>
                </tr>
                <tr>
                  <td data-label="Formasi">Cum laude</td>
                  <td className="num" data-label="TWK">-</td>
                  <td className="num" data-label="TIU">{cumlaude.tiu ?? "-"}</td>
                  <td className="num" data-label="TKP">-</td>
                  <td className="num" data-label="Total">{cumlaude.total ?? "-"}</td>
                </tr>
                <tr>
                  <td data-label="Formasi">Disabilitas / Papua</td>
                  <td className="num" data-label="TWK">-</td>
                  <td className="num" data-label="TIU">{disabilitas.tiu ?? "-"}</td>
                  <td className="num" data-label="TKP">-</td>
                  <td className="num" data-label="Total">{disabilitas.total ?? "-"}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="muted small">Bobot nilai akhir: SKD {weights.skd}% · SKB {weights.skb}%.</p>
          <p className="muted small">{rankingRule}.</p>
        </article>

        <article className="card">
          <h2>Syarat umum</h2>
          <ul className="list">
            {requirements.map((req) => (
              <li key={req}>{req}</li>
            ))}
          </ul>
        </article>
      </section>

      <section className="card">
        <h2>Pertanyaan yang sering muncul</h2>
        <div className="faq">
          {flow.faq.map((item) => (
            <details key={item.q}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <p className="muted small">
        Sumber: {flow.source}. Situs ini bukan situs resmi BKN; selalu ikuti pengumuman instansi dan{" "}
        <a className="link" href={flow.portal} target="_blank" rel="noreferrer">
          sscasn.bkn.go.id
        </a>
        .
      </p>
    </div>
  );
}
