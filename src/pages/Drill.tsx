import { useCallback, useEffect, useState } from "react";
import { Rendered } from "../components/Rendered";
import { api, errorMessage } from "../lib/api";
import type { Meta } from "../lib/types";

interface DrillQuestion {
  id: string;
  section: string;
  topic: string;
  difficulty: number;
  stem: string;
  stem_svg: string | null;
  option_type: string | null;
  options: string[];
  answer: number | null;
  weights: number[] | null;
  explanation: string;
}

const SECTIONS = [
  { key: "TWK", label: "TWK", hint: "Nasionalisme, integritas, bela negara" },
  { key: "TIU", label: "TIU", hint: "Verbal, numerik, figural" },
  { key: "TKP", label: "TKP", hint: "Pelayanan, jejaring, sosial budaya" },
  { key: "SKB", label: "SKB", hint: "Sesuai rumpun jabatan" },
] as const;

const LABELS = ["A", "B", "C", "D", "E"];

export default function Drill() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [section, setSection] = useState<string>("TIU");
  const [group, setGroup] = useState<string>("administrasi");
  const [questions, setQuestions] = useState<DrillQuestion[] | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Meta>("/api/meta").then(setMeta).catch(() => undefined);
  }, []);

  const current = questions?.[index] ?? null;
  const done = questions !== null && index >= questions.length;

  const start = useCallback(
    async (nextSection: string, nextGroup: string) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ section: nextSection, count: "10" });
        if (nextSection === "SKB") params.set("group", nextGroup);
        const res = await api<{ drill: { questions: DrillQuestion[] } }>(`/api/drill?${params}`);
        setQuestions(res.drill.questions);
        setIndex(0);
        setPicked(null);
        setScore(0);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const choose = (i: number) => {
    if (picked !== null || !current) return;
    setPicked(i);
    const correct = current.answer !== null ? i === current.answer : (current.weights?.[i] ?? 0) >= 5;
    if (correct) setScore((s) => s + 1);
  };

  const next = () => {
    if (picked === null) return;
    setIndex((i) => i + 1);
    setPicked(null);
  };

  useEffect(() => {
    if (!current || done) return;
    const onKey = (e: KeyboardEvent) => {
      if (picked === null) {
        const n = Number(e.key);
        if (n >= 1 && n <= current.options.length) {
          e.preventDefault();
          choose(n - 1);
        }
        return;
      }
      if (e.key === "Enter" || e.key === "ArrowRight") {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const groups = meta?.skbGroups ?? [];

  return (
    <div className="stack-lg">
      <header className="stack-sm">
        <h1>Latihan cepat</h1>
        <p className="muted">
          10 soal, jawaban dan pembahasan langsung muncul. Tidak disimpan dan tidak masuk peringkat — aman dicoba
          berkali-kali.
        </p>
      </header>

      <section className="card stack">
        <div className="chips" role="group" aria-label="Pilih bagian soal">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              type="button"
              className={`chip ${section === s.key ? "chip-active" : ""}`}
              aria-pressed={section === s.key}
              onClick={() => {
                setSection(s.key);
                setQuestions(null);
              }}
              title={s.hint}
            >
              {s.label}
            </button>
          ))}
        </div>

        {section === "SKB" && (
          <div className="field">
            <label htmlFor="drill-group">Rumpun jabatan</label>
            <select id="drill-group" className="input" value={group} onChange={(e) => setGroup(e.target.value)}>
              {groups.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="row-actions">
          <button type="button" className="btn btn-primary" onClick={() => start(section, group)} disabled={loading}>
            {loading ? "Menyiapkan…" : questions ? "Soal baru" : "Mulai 10 soal"}
          </button>
          {questions && !done && <span className="muted small">Benar {score} dari {index + (picked === null ? 0 : 1)}</span>}
        </div>
        {error && <p className="muted small">{error}</p>}
      </section>


      {current && !done && (
        <section className="card stack exam-card-head" aria-live="polite">
          <div className="exam-meta">
            <span className="pill">
              Soal {index + 1} / {questions!.length} · {current.section}
            </span>
            <span className="muted small">{current.topic}</span>
            <div className="progress" aria-hidden="true">
              <span style={{ width: `${(index / questions!.length) * 100}%` }} />
            </div>
          </div>

          <div className="exam-stem">
            <Rendered text={current.stem} />
            {current.stem_svg && (
              <div className="stem-svg">
                <Rendered text={current.stem_svg} />
              </div>
            )}
          </div>

          <div className={`options ${current.option_type === "svg" ? "options-svg" : ""}`} role="group" aria-label="Pilihan jawaban">
            {current.options.map((opt, i) => {
              const answer = current.answer ?? current.weights?.indexOf(5) ?? -1;
              const state = picked === null ? "" : i === answer ? "option-correct" : i === picked ? "option-wrong" : "option-dim";
              return (
                <button
                  key={i}
                  type="button"
                  className={`option ${state}`}
                  disabled={picked !== null}
                  aria-pressed={picked === i}
                  onClick={() => choose(i)}
                >
                  <span className="option-key">{LABELS[i]}</span>
                  <span className="option-text">
                    <Rendered text={opt} />
                  </span>
                </button>
              );
            })}
          </div>

          {picked !== null && (
            <div className="drill-feedback">
              <p>
                <strong>
                  {current.answer !== null
                    ? picked === current.answer
                      ? "Benar."
                      : `Belum tepat. Jawaban: ${LABELS[current.answer]}.`
                    : `Poin untuk pilihan ini: ${current.weights?.[picked] ?? 0}/5.`}
                </strong>{" "}
                {current.explanation}
              </p>
              <button type="button" className="btn btn-primary" onClick={next}>
                {index + 1 === questions!.length ? "Lihat hasil" : "Soal berikutnya"}
              </button>
            </div>
          )}
        </section>
      )}

      {done && questions && (
        <section className="card stack">
          <h2>
            Selesai — {score} / {questions.length} benar
          </h2>
          <p className="muted">
            {score === questions.length
              ? "Semua benar. Naikkan tingkat kesulitan dengan bagian lain."
              : "Buka pembahasan tiap soal di bawah, lalu ulangi dengan set baru."}
          </p>
          <ol className="review-options">
            {questions.map((q) => (
              <li key={q.id}>
                <span className="muted small">{q.topic}</span>
                <span>
                  {q.options.map((opt, i) => (i === q.answer ? <Rendered key={i} text={opt} /> : null))}
                  {q.answer === null && q.weights ? `Poin maksimum: ${Math.max(...q.weights)}` : null}
                </span>
              </li>
            ))}
          </ol>
          <div className="row-actions">
            <button type="button" className="btn btn-primary" onClick={() => start(section, group)}>
              Set baru
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
