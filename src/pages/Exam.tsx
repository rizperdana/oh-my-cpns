import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Rendered } from "../components/Rendered";
import { api, errorMessage, formatDuration } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { AttemptDetail, ClientQuestion, Flag, Result } from "../lib/types";

/**
 * Jawaban hanya hidup di memori. Salinan draf di perangkat melindungi peserta
 * dari refresh/HP mati saat ujian 100 menit, tanpa menambah tulisan D1.
 */
const draftKey = (id: string) => `omcpns.draft.${id}`;

function readDraft(id: string): { answers: Record<string, Answer>; doubts: Record<string, boolean>; index: number } | null {
  try {
    const raw = JSON.parse(localStorage.getItem(draftKey(id)) ?? "null") as {
      answers?: Record<string, Answer>;
      doubts?: Record<string, boolean>;
      index?: number;
      ts?: number;
    } | null;
    if (!raw || typeof raw.ts !== "number" || Date.now() - raw.ts > 6 * 3600_000) return null;
    return { answers: raw.answers ?? {}, doubts: raw.doubts ?? {}, index: raw.index ?? 0 };
  } catch {
    return null;
  }
}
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
const SECTIONS = ["TWK", "TIU", "TKP", "SKB"] as const;

const emptySignals = () => ({
  blur: 0,
  paste: 0,
  copy: 0,
  contextmenu: 0,
  shortcut: 0,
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
  const [doubts, setDoubts] = useState<Record<string, boolean>>({});
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [review, setReview] = useState<ReviewQuestion[] | null>(null);
  const [showReview, setShowReview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rankState, setRankState] = useState<"idle" | "saved" | "blocked">("idle");
  const [paused, setPaused] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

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
          const draft = readDraft(a.id);
          if (draft) {
            setAnswers(draft.answers);
            setDoubts(draft.doubts);
            setIndex(Math.min(a.questions.length - 1, Math.max(0, draft.index)));
          }
          setRemaining(Math.max(0, new Date(a.deadlineAt).getTime() - Date.now()));
        }
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [id]);

  useEffect(() => {
    if (!attempt || attempt.finishedAt || !id || result) return;
    try {
      localStorage.setItem(draftKey(id), JSON.stringify({ answers, doubts, index, ts: Date.now() }));
    } catch {
      /* kuota storage penuh: ujian tetap berjalan */
    }
  }, [attempt, id, answers, doubts, index, result]);

  const submit = useCallback(async () => {
    if (!id || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setConfirming(false);
    try {
      const res = await api<{ result: Result }>(`/api/attempts/${id}/submit`, {
        method: "POST",
        body: JSON.stringify({ answers: answersRef.current, signals: signals.current, submission: "casual" }),
      });
      try {
        localStorage.removeItem(draftKey(id));
      } catch {
        /* storage penuh/mode privat: tidak menghalangi submit */
      }
      setResult(res.result);
    } catch (err) {
      setError(errorMessage(err));
      submittedRef.current = false;
    } finally {
      setSubmitting(false);
    }
  }, [id]);

  // timer
  useEffect(() => {
    if (!attempt || result || !attempt.deadlineAt) return;
    const deadline = new Date(attempt.deadlineAt).getTime();
    const tick = () => {
      const left = Math.max(0, deadline - Date.now());
      setRemaining(left);
      if (left === 0) {
        setError("Waktu habis, jawaban dikirim otomatis.");
        void submit();
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, result, submit]);

  // anti-cheat signals: semua upaya menyalin, menempel, membuka menu, dan
  // pintasan DevTools dihitung lalu diblokir supaya soal tidak bisa dibawa keluar.
  useEffect(() => {
    if (result) return;
    const s = signals.current;

    const block = (e: Event, key: "copy" | "paste" | "contextmenu") => {
      e.preventDefault();
      s[key] += 1;
    };
    const onCopy = (e: Event) => block(e, "copy");
    const onCut = (e: Event) => block(e, "copy");
    const onPaste = (e: Event) => block(e, "paste");
    const onContext = (e: Event) => block(e, "contextmenu");
    const onBlur = () => {
      s.blur += 1;
      setPaused((n) => n + 1);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt.current = Date.now();
        setPaused((n) => n + 1);
      } else if (hiddenAt.current) {
        s.visibility_hidden_ms += Date.now() - hiddenAt.current;
        hiddenAt.current = null;
      }
    };
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement));
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (submittedRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    const onKey = (e: KeyboardEvent) => {
      const combo = e.ctrlKey || e.metaKey;
      const blocked =
        e.key === "F12" ||
        (combo && e.shiftKey && ["I", "J", "C", "K"].includes(e.key.toUpperCase())) ||
        (combo && ["U", "S", "P"].includes(e.key.toUpperCase()));
      if (blocked) {
        e.preventDefault();
        s.shortcut += 1;
      }
    };

    s.webdriver = Boolean((navigator as Navigator & { webdriver?: boolean }).webdriver);
    s.devtools = window.outerWidth - window.innerWidth > 200 || window.outerHeight - window.innerHeight > 240;

    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCut);
    document.addEventListener("paste", onPaste);
    document.addEventListener("contextmenu", onContext);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCut);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("contextmenu", onContext);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [result]);

  const current = questions[index];

  const choose = (choice: number) => {
    if (!current) return;
    const elapsed = Date.now() - questionStart.current;
    questionStart.current = Date.now();
    setAnswers((prev) => ({ ...prev, [current.id]: { choice, ms: elapsed } }));
  };

  const goto = (next: number) => {
    setIndex(Math.min(questions.length - 1, Math.max(0, next)));
    questionStart.current = Date.now();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (result || confirming || paused) return;
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const pos = LABELS.indexOf(e.key.toUpperCase());
      if (pos >= 0 && pos < (current?.options.length ?? 0)) {
        e.preventDefault();
        choose(pos);
      } else if (e.key === "ArrowRight") goto(index + 1);
      else if (e.key === "ArrowLeft") goto(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, index, result, confirming, paused, questions.length]);

  const answeredCount = useMemo(() => Object.values(answers).filter((a) => a.choice !== null).length, [answers]);
  const doubtful = useMemo(() => Object.values(doubts).filter(Boolean).length, [doubts]);
  const progress = questions.length ? Math.round((answeredCount / questions.length) * 100) : 0;

  const nextBlank = () => {
    for (let step = 1; step <= questions.length; step++) {
      const at = (index + step) % questions.length;
      if (answers[questions[at].id]?.choice === undefined) return goto(at);
    }
    goto(index);
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      setFullscreen(Boolean(document.fullscreenElement));
    } catch {
      setError("Browser menolak mode layar penuh. Ujian tetap bisa dikerjakan.");
    }
  };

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
  // Laju: sisa detik dibagi sisa soal, dibandingkan jatah rata-rata ujian.
  const unanswered = questions.length - answeredCount;
  const budgetSec = Math.round((attempt.minutes * 60) / questions.length);
  const paceSec = unanswered > 0 ? Math.round(remaining / 1000 / unanswered) : 0;
  const paceState = unanswered === 0 ? "selesai" : paceSec < budgetSec * 0.6 ? "tergesa" : paceSec > budgetSec * 1.8 ? "longgar" : "pas";
  const sections = SECTIONS.map((name) => ({
    name,
    items: questions.map((q, i) => ({ q, i })).filter(({ q }) => q.section === name),
  })).filter((s) => s.items.length > 0);

  return (
    <div className={paused ? "exam exam-paused" : "exam"}>
      <header className="exam-bar">
        <div className="exam-meta">
          <span className="pill">{attempt.mode.toUpperCase()}</span>
          {attempt.groupLabel ? <span className="muted small">{attempt.groupLabel}</span> : null}
          <span className="muted small">
            {answeredCount}/{questions.length} terjawab
            {doubtful ? ` · ${doubtful} ragu` : ""}
          </span>
          <span className={`small pace pace-${paceState}`} title={`Jatah rata-rata ${budgetSec} detik per soal`}>
            {unanswered === 0 ? "semua terjawab" : `± ${paceSec} dtk/soal sisa`}
          </span>
        </div>
        <div className={lowTime ? "exam-timer danger" : "exam-timer"} aria-live="off">
          {formatDuration(remaining)}
        </div>
        <div className="exam-tools">
          <div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ transform: `scaleX(${progress / 100})` }} />
          </div>
          <button type="button" className="btn btn-sm" onClick={() => void toggleFullscreen()}>
            {fullscreen ? "Keluar layar penuh" : "Layar penuh"}
          </button>
        </div>
      </header>

      <div className="exam-body">
        <aside className="exam-nav" aria-label="Navigasi soal">
          {sections.map((section) => (
            <div key={section.name} className="nav-group">
              <p className="nav-group-title">
                {section.name}
                <span className="muted">
                  {section.items.filter(({ q }) => answers[q.id]?.choice !== undefined).length}/{section.items.length}
                </span>
              </p>
              <div className="nav-grid">
                {section.items.map(({ q, i }) => {
                  const done = answers[q.id]?.choice !== undefined;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      title={`Soal ${i + 1}${doubts[q.id] ? " · ragu" : ""}`}
                      className={[
                        "qbtn",
                        i === index ? "qbtn-active" : "",
                        doubts[q.id] ? "qbtn-doubt" : done ? "qbtn-done" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={() => goto(i)}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="nav-legend small muted">
            <span><i className="legend-mark legend-mark-done" /> terjawab</span>
            <span><i className="legend-mark legend-mark-doubt" /> ragu</span>
            <span><i className="legend-mark" /> belum</span>
          </div>
        </aside>

        <article className="exam-card card">
          <header className="exam-card-head">
            <span className="pill pill-soft">
              Soal {index + 1} / {questions.length} · {current.section}
            </span>
            <span className="muted small">{current.topic}</span>
          </header>

          <p className="exam-stem">
            <Rendered text={current.stem} />
          </p>
          {current.stem_svg ? (
            <div className="stem-svg"><Rendered text={current.stem_svg} /></div>
          ) : null}

          <div className={current.option_type === "svg" ? "options options-svg" : "options"}>
            {current.options.map((option, i) => {
              const selected = answers[current.id]?.choice === i;
              return (
                <button
                  key={`${current.id}-${i}`}
                  type="button"
                  className={selected ? "option selected" : "option"}
                  aria-pressed={selected}
                  onClick={() => choose(i)}
                >
                  <span className="option-key">{LABELS[i]}</span>
                  <span className="option-text">
                    <Rendered text={option} />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="exam-tools-row">
            <button
              type="button"
              className={doubts[current.id] ? "btn btn-sm btn-warn" : "btn btn-sm"}
              onClick={() => setDoubts((prev) => ({ ...prev, [current.id]: !prev[current.id] }))}
            >
              {doubts[current.id] ? "Ragu ditandai" : "Tandai ragu-ragu"}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={nextBlank}>
              Lompat ke yang kosong
            </button>
          </div>

          <footer className="exam-actions">
            <button className="btn" type="button" disabled={index === 0} onClick={() => goto(index - 1)}>
              Sebelumnya
            </button>
            {index < questions.length - 1 ? (
              <button className="btn btn-primary" type="button" onClick={() => goto(index + 1)}>
                Berikutnya
              </button>
            ) : (
              <button className="btn btn-primary" type="button" onClick={() => setConfirming(true)} disabled={submitting}>
                Selesai & kirim
              </button>
            )}
          </footer>
        </article>
      </div>

      <div className="exam-foot">
        <span className="muted small">
          Tekan A sampai {LABELS[(current.options.length || 4) - 1]} untuk memilih, tombol panah untuk pindah soal. Menyalin,
          menempel, klik kanan, dan pintasan DevTools diblokir serta dicatat.
        </span>
        <button className="btn btn-ghost btn-sm" type="button" onClick={() => setConfirming(true)} disabled={submitting}>
          Akhiri sekarang
        </button>
      </div>
      {error ? <p className="error">{error}</p> : null}

      {confirming ? (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="submit-title">
          <div className="modal-card">
            <h2 id="submit-title">Kirim jawaban?</h2>
            <ul className="list small">
              <li>{answeredCount} soal terjawab, {questions.length - answeredCount} masih kosong.</li>
              <li>{doubtful} soal ditandai ragu-ragu.</li>
              <li>Setelah dikirim, jawaban tidak bisa diubah.</li>
            </ul>
            <div className="row-actions">
              <button className="btn btn-primary" type="button" onClick={() => void submit()} disabled={submitting}>
                {submitting ? "Mengirim…" : "Kirim sekarang"}
              </button>
              <button className="btn btn-ghost" type="button" onClick={() => setConfirming(false)}>
                Kembali mengerjakan
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {paused > 0 && !confirming ? (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pause-title">
          <div className="modal-card">
            <h2 id="pause-title">Ujian dijeda</h2>
            <p className="small">
              Anda keluar dari halaman ujian {paused} kali. Timer tetap berjalan dan kejadian ini dicatat pada hasil.
              Soal disembunyikan sampai Anda kembali.
            </p>
            <p className="small muted">Selesaikan di satu tab, tanpa membuka jendela lain.</p>
            <button className="btn btn-primary" type="button" onClick={() => setPaused(0)}>
              Kembali ke ujian
            </button>
          </div>
        </div>
      ) : null}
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
  const wrongIds = (result.detail ?? []).filter((d) => !d.correct).map((d) => d.id).slice(0, 25);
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
            <span className="badge badge-cheat">Terindikasi curang; tidak bisa masuk peringkat</span>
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
            <p className="stat-big">{skb.answered ? Math.round((skb.correct / skb.answered) * 100) : 0}%</p>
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
                    flag.severity === "cheat"
                      ? "badge badge-cheat"
                      : flag.severity === "warn"
                        ? "badge badge-warn"
                        : "badge badge-soft"
                  }
                >
                  {flag.severity}
                </span>{" "}
                {flag.label}
                {flag.detail ? <span className="muted small"> ({flag.detail})</span> : null}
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
          <button
            className="btn btn-primary"
            type="button"
            onClick={onRank}
            disabled={!user || cheating || rankState === "saved"}
          >
            {rankState === "saved" ? "Tersimpan di peringkat" : "Kirim sebagai skor peringkat"}
          </button>
          <button className="btn" type="button" onClick={onReview}>
            Lihat pembahasan
          </button>
          {wrongIds.length > 0 ? (
            <Link className="btn" to={`/dril?ids=${encodeURIComponent(wrongIds.join(","))}`}>
              Ulangi {wrongIds.length} soal salah
            </Link>
          ) : null}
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
        {cheating ? <p className="small muted">Skor dengan sinyal curang hanya bisa disimpan sebagai latihan pribadi.</p> : null}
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
              <p>
                <Rendered text={q.stem} />
              </p>
              {q.stem_svg ? (
                <div className="stem-svg"><Rendered text={q.stem_svg} /></div>
              ) : null}
              <ul className="review-options">
                {q.options.map((option, oi) => {
                  const isAnswer = q.answer !== null ? oi === q.answer : false;
                  const isChosen = q.chosen === oi;
                  return (
                    <li
                      key={`${q.id}-${oi}`}
                      className={[isAnswer ? "answer" : "", isChosen ? "chosen" : ""].filter(Boolean).join(" ")}
                    >
                      <span className="option-key">{LABELS[oi]}</span>
                      <span>
                        <Rendered text={option} />
                        {q.weights ? <span className="muted small"> (bobot {q.weights[oi]})</span> : null}
                      </span>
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
