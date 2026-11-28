import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, errorMessage, formatDuration } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { AttemptDetail, ClientQuestion, Flag, Result } from "../lib/types";

interface Answer {
  choice: number | null;
  ms?: number;
}

interface ReviewQuestion {
  id: string;
  section: string;
  topic: string;
  stem: string;
  stem_svg: string | null;
  options: string[];
  answer: number | null;
  weights: number[] | null;
  explanation: string;
  chosen: number | null;
}

const LABELS = ["A", "B", "C", "D", "E"];

const emptySignals = () => ({
  blur: 0,
  paste: 0,
  fullscreen_exit: 0,
  webdriver: false,
  devtools: false,
  visibility_hidden_ms: 0,
  keydown_allowed: true,
});

export default function Exam() {
  const { id } = useParams();
  const { user } = useAuth();

  const [attempt, setAttempt] = useState<AttemptDetail | null>(null);
  const [questions, setQuestions] = useState<ClientQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [review, setReview] = useState<ReviewQuestion[] | null>(null);
  const [showReview, setShowReview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rankState, setRankState] = useState<"idle" | "saved" | "blocked">("idle");

  const signals = useRef(emptySignals());
  const questionStart = useRef(Date.now());
  const hiddenAt = useRef<number | null>(null);
  const answersRef = useRef(answers);
  const submittedRef = useRef(false);
  answersRef.current = answers;

  useEffect(() => {
    if (!id) return;
    let alive = true;
    api<{ attempt: AttemptDetail }>(`/api/attempts/${id}`)
      .then((res) => {
        if (!alive) return;
        const a = res.attempt;
        setAttempt(a);
        setQuestions(a.questions);
        if (a.finishedAt) {
          setResult({
            attemptId: a.id,
            mode: a.mode,
            groupKey: a.groupKey,
            groupLabel: a.groupLabel,
            total: a.score ?? 0,
            max: a.maxScore ?? 0,
            breakdown: a.breakdown ?? { kind: "skb", total: 0, max: 0, correct: 0, answered: 0, questions: 0 },
            flags: a.flags ?? [],
            severity: a.flagged ? "cheat" : "clean",
            durationMs: a.durationMs ?? 0,
            deadlineExceeded: false,
            submission: a.submission,
            acceptedAsRank: a.submission === "rank",
            needsAccount: false,
          });
        } else {
          setRemaining(Math.max(0, new Date(a.deadlineAt).getTime() - Date.now()));
        }
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [id]);

  const submit = useCallback(
    async (reason?: "time") => {
      if (!id || submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      const now = answersRef.current[questions[index]?.id ?? ""];
      void now;
      try {
        const res = await api<{ result: Result }>(`/api/attempts/${id}/submit`, {
          method: "POST",
          body: JSON.stringify({
            answers: answersRef.current,
            signals: signals.current,
            submission: "casual",
          }),
        });
        setResult(res.result);
        if (reason === "time") setError("Waktu habis — jawaban dikirim otomatis.");
      } catch (err) {
        setError(errorMessage(err));
        submittedRef.current = false;
      } finally {
        setSubmitting(false);
      }
    },
    [id, questions, index],
  );

  // timer
  useEffect(() => {
    if (!attempt || result || !attempt.deadlineAt) return;
    const deadline = new Date(attempt.deadlineAt).getTime();
    const tick = () => {
      const left = Math.max(0, deadline - Date.now());
      setRemaining(left);
      if (left === 0) void submit("time");
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, result, submit]);

  // anti-cheat signals
  useEffect(() => {
    if (result) return;
    const onBlur = () => {
      signals.current.blur += 1;
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt.current = Date.now();
      else if (hiddenAt.current) {
        signals.current.visibility_hidden_ms += Date.now() - hiddenAt.current;
        hiddenAt.current = null;
      }
    };
    const onPaste = () => {
      signals.current.paste += 1;
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) signals.current.fullscreen_exit += 1;
    };
    signals.current.webdriver = Boolean((navigator as Navigator & { webdriver?: boolean }).webdriver);
    signals.current.devtools = window.outerWidth - window.innerWidth > 200 || window.outerHeight - window.innerHeight > 240;

    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("paste", onPaste);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [result]);

  const current = questions[index];

  const choose = (choice: number) => {
    if (!current) return;
    const elapsed = Date.now() - questionStart.current;
    questionStart.current = Date.now();
    setAnswers((prev) => ({ ...prev, [current.id]: { choice, ms: elapsed } }));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (result) return;
      const key = e.key.toUpperCase();
      const pos = LABELS.indexOf(key);
      if (pos >= 0 && pos < (current?.options.length ?? 0)) {
        e.preventDefault();
        choose(pos);
      } else if (e.key === "ArrowRight") setIndex((i) => Math.min(questions.length - 1, i + 1));
      else if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const answeredCount = useMemo(() => Object.values(answers).filter((a) => a.choice !== null).length, [answers]);

  const saveAsRank = async () => {
    if (!id) return;
    try {
      await api(`/api/attempts/${id}/submission`, {
        method: "PATCH",
        body: JSON.stringify({ submission: "rank" }),
      });
      setRankState("saved");
      setResult((prev) => (prev ? { ...prev, submission: "rank", acceptedAsRank: true } : prev));
    } catch (err) {
      const message = errorMessage(err);
      setRankState(message.includes("curang") ? "blocked" : "idle");
      setError(message);
    }
  };

  const loadReview = async () => {
    if (!id || review) {
      setShowReview(true);
      return;
    }
    try {
      const res = await api<{ review: { questions: ReviewQuestion[] } }>(`/api/attempts/${id}/review`);
      setReview(res.review.questions);
      setShowReview(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (error && !attempt) return <p className="error">{error}</p>;
  if (!attempt) return <p className="muted">Memuat ujian…</p>;

  if (result) {
    return (
      <div className="stack-lg">
        <ResultView result={result} onReview={loadReview} onRank={saveAsRank} rankState={rankState} user={user} />
        {showReview && review ? <ReviewList questions={review} /> : null}
        {showReview && !review ? <p className="muted">Memuat pembahasan…</p> : null}
      </div>
    );
  }

  if (!current) return <p className="muted">Soal belum tersedia.</p>;

  const lowTime = remaining < 5 * 60_000;

  return (
    <div className="exam">
      <header className="exam-bar">
        <div>
          <span className="pill">{attempt.mode.toUpperCase()}</span>
          {attempt.groupLabel ? <span className="muted small"> {attempt.groupLabel}</span> : null}
        </div>
        <div className={lowTime ? "exam-timer danger" : "exam-timer"} aria-live="polite">
          {formatDuration(remaining)}
        </div>
        <div className="exam-progress small muted">
          {answeredCount}/{questions.length} terjawab
        </div>
      </header>

      <div className="exam-body">
        <aside className="exam-nav" aria-label="Navigasi soal">
          {questions.map((q, i) => {
            const done = answers[q.id]?.choice !== null && answers[q.id]?.choice !== undefined;
            return (
              <button
                key={q.id}
                type="button"
                className={i === index ? "qbtn qbtn-active" : done ? "qbtn qbtn-done" : "qbtn"}
                onClick={() => {
                  setIndex(i);
                  questionStart.current = Date.now();
                }}
              >
                {i + 1}
              </button>
            );
          })}
        </aside>

        <article className="exam-card card">
          <header className="exam-card-head">
            <span className="pill pill-soft">
              Soal {index + 1} / {questions.length} · {current.section}
            </span>
            <span className="muted small">{current.topic}</span>
          </header>

          <p className="exam-stem">{current.stem}</p>
          {current.stem_svg ? <div className="stem-svg" dangerouslySetInnerHTML={{ __html: current.stem_svg }} /> : null}

          <div className="options">
            {current.options.map((option, i) => {
              const selected = answers[current.id]?.choice === i;
              return (
                <button
                  key={`${current.id}-${i}`}
                  type="button"
                  className={selected ? "option selected" : "option"}
                  onClick={() => choose(i)}
                >
                  <span className="option-key">{LABELS[i]}</span>
                  <span className="option-text">{option}</span>
                </button>
              );
            })}
          </div>

          <footer className="exam-actions">
            <button className="btn" type="button" disabled={index === 0} onClick={() => setIndex((i) => Math.max(0, i - 1))}>
              ← Sebelumnya
            </button>
            {index < questions.length - 1 ? (
              <button className="btn btn-primary" type="button" onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))}>
                Berikutnya →
              </button>
            ) : (
              <button className="btn btn-primary" type="button" onClick={() => void submit()} disabled={submitting}>
                {submitting ? "Mengirim…" : "Selesai & kirim"}
              </button>
            )}
          </footer>
        </article>
      </div>

      <div className="exam-foot">
        <span className="muted small">
          Tekan A–D untuk memilih, ← → untuk pindah soal. Berpindah tab dan menempel teks dicatat.
        </span>
        <button className="btn btn-ghost btn-sm" type="button" onClick={() => void submit()} disabled={submitting}>
          Akhiri sekarang
        </button>
      </div>
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}

function ResultView({
  result,
  onRank,
  onReview,
  rankState,
  user,
}: {
  result: Result;
  onRank: () => void;
  onReview: () => void;
  rankState: "idle" | "saved" | "blocked";
  user: { id: number } | null;
}) {
  const cheating = result.severity === "cheat";
  const skd = result.breakdown.kind === "skd" ? result.breakdown : null;
  const skb = result.breakdown.kind === "skb" ? result.breakdown : null;

  return (
    <div className="stack-lg">
      <section className="result-head card">
        <div>
          <span className="pill">{result.mode.toUpperCase()}</span>
          <h1>
            {result.total} <span className="muted">/ {result.max}</span>
          </h1>
          <p className="muted small">
            Selesai dalam {formatDuration(result.durationMs)}
            {result.groupLabel ? ` · ${result.groupLabel}` : ""}
          </p>
        </div>
        <div className="result-verdict">
          {cheating ? (
            <span className="badge badge-cheat">Terindikasi curang — tidak bisa masuk peringkat</span>
          ) : result.severity === "warn" ? (
            <span className="badge badge-warn">Ada sinyal perlu ditinjau</span>
          ) : (
            <span className="badge badge-clean">Bersih</span>
          )}
          <span className="badge badge-soft">
            {result.submission === "rank" ? "Skor peringkat" : "Latihan pribadi"}
          </span>
        </div>
      </section>

      {skd ? (
        <section className="grid-3">
          {(["TWK", "TIU", "TKP"] as const).map((key) => {
            const s = skd.sections[key];
            const threshold = key === "TWK" ? skd.threshold.twk : key === "TIU" ? skd.threshold.tiu : skd.threshold.tkp;
            const passed = key === "TWK" ? skd.passed.twk : key === "TIU" ? skd.passed.tiu : skd.passed.tkp;
            return (
              <article key={key} className={passed ? "card stat-card pass" : "card stat-card fail"}>
                <h2>{key}</h2>
                <p className="stat-big">
                  {s.points} <span className="muted small">/ {s.max}</span>
                </p>
                <p className="small muted">
                  Ambang {threshold} · {passed ? "lolos" : "belum lolos"} · {s.correct}/{s.total} benar
                </p>
              </article>
            );
          })}
        </section>
      ) : skb ? (
        <section className="grid-3">
          <article className="card stat-card">
            <h2>Benar</h2>
            <p className="stat-big">{skb.correct}</p>
            <p className="small muted">dari {skb.questions} soal</p>
          </article>
          <article className="card stat-card">
            <h2>Terjawab</h2>
            <p className="stat-big">{skb.answered}</p>
            <p className="small muted">kosong {skb.questions - skb.answered}</p>
          </article>
          <article className="card stat-card">
            <h2>Akurasi</h2>
            <p className="stat-big">
              {skb.answered ? Math.round((skb.correct / skb.answered) * 100) : 0}%
            </p>
            <p className="small muted">dari soal yang dijawab</p>
          </article>
        </section>
      ) : null}

      <section className="card">
        <h2>Catatan pengawasan</h2>
        {result.flags.length === 0 ? (
          <p className="small muted">Tidak ada sinyal mencurigakan yang tercatat.</p>
        ) : (
          <ul className="flag-list">
            {result.flags.map((flag: Flag) => (
              <li key={flag.code}>
                <span
                  className={
                    flag.severity === "cheat" ? "badge badge-cheat" : flag.severity === "warn" ? "badge badge-warn" : "badge badge-soft"
                  }
                >
                  {flag.severity}
                </span>{" "}
                {flag.label}
                {flag.detail ? <span className="muted small"> — {flag.detail}</span> : null}
              </li>
            ))}
          </ul>
        )}
        <p className="small muted">
          Ini bukan penilaian resmi. Sinyal hanya penanda untuk Anda sendiri; tidak ada yang diblokir.
        </p>
      </section>

      <section className="card">
        <h2>Simpan hasil ini sebagai apa?</h2>
        <div className="row-actions">
          <button className="btn btn-primary" type="button" onClick={onRank} disabled={!user || cheating || rankState === "saved"}>
            {rankState === "saved" ? "Tersimpan di peringkat" : "Kirim sebagai skor peringkat"}
          </button>
          <button className="btn" type="button" onClick={onReview}>
            Lihat pembahasan
          </button>
          <Link className="btn btn-ghost" to="/latihan">
            Latihan lagi
          </Link>
        </div>
        {!user ? (
          <p className="small muted">
            Masuk dulu untuk ikut papan peringkat.{" "}
            <Link to="/masuk" className="link">
              Masuk atau daftar
            </Link>
            .
          </p>
        ) : null}
        {cheating ? (
          <p className="small muted">Skor dengan sinyal curang hanya bisa disimpan sebagai latihan pribadi.</p>
        ) : null}
        {rankState === "saved" ? (
          <p className="small muted">
            Skor masuk papan peringkat.{" "}
            <Link to="/peringkat" className="link">
              Lihat peringkat
            </Link>
            .
          </p>
        ) : null}
      </section>
    </div>
  );
}

function ReviewList({ questions }: { questions: ReviewQuestion[] }) {
  return (
    <section className="card">
      <h2>Pembahasan</h2>
      <ol className="review-list">
        {questions.map((q, i) => {
          const correct =
            q.answer !== null
              ? q.chosen === q.answer
              : q.weights && q.chosen !== null
                ? q.weights[q.chosen] >= Math.max(...q.weights)
                : false;
          return (
            <li key={q.id} className={correct ? "review-item ok" : q.chosen === null ? "review-item empty" : "review-item bad"}>
              <header>
                <span className="muted small">
                  {i + 1}. {q.section} · {q.topic}
                </span>
                <span className={correct ? "badge badge-clean" : "badge badge-warn"}>
                  {q.chosen === null ? "kosong" : correct ? "benar" : "salah"}
                </span>
              </header>
              <p>{q.stem}</p>
              <ul className="review-options">
                {q.options.map((option, oi) => {
                  const isAnswer = q.answer !== null ? oi === q.answer : false;
                  const isChosen = q.chosen === oi;
                  return (
                    <li
                      key={`${q.id}-${oi}`}
                      className={[isAnswer ? "answer" : "", isChosen ? "chosen" : ""].filter(Boolean).join(" ")}
                    >
                      <span className="option-key">{LABELS[oi]}</span> {option}
                      {q.weights ? <span className="muted small"> (bobot {q.weights[oi]})</span> : null}
                    </li>
                  );
                })}
              </ul>
              <p className="small muted">{q.explanation}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
