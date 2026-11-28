import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { User } from "../lib/types";

export default function Login() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, setUser } = useAuth();

  const [tab, setTab] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get("error"));
  const [googleReady, setGoogleReady] = useState(true);

  useEffect(() => {
    if (user) navigate("/profil", { replace: true });
  }, [user, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const path = tab === "login" ? "/api/auth/login" : "/api/auth/register";
      const body = tab === "login" ? { username, password } : { username, password, displayName };
      const res = await api<{ user: User }>(path, { method: "POST", body: JSON.stringify(body) });
      setUser(res.user);
      navigate("/profil");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setError(null);
    try {
      const res = await fetch("/api/auth/google/start", { redirect: "manual" });
      if (res.status === 503) {
        setGoogleReady(false);
        setError("Login Google belum diaktifkan di server ini.");
        return;
      }
      window.location.href = "/api/auth/google/start";
    } catch {
      setError("Tidak bisa menghubungi server.");
    }
  };

  return (
    <div className="auth-wrap">
      <section className="card auth-card">
        <h1>{tab === "login" ? "Masuk" : "Buat akun"}</h1>
        <p className="muted small">
          Cukup username dan password — tanpa nomor telepon. Akun dipakai untuk menyimpan progres dan ikut papan
          peringkat. Latihan tetap bisa dilakukan tanpa akun.
        </p>

        <div className="tabs tabs-soft">
          <button type="button" className={tab === "login" ? "tab active" : "tab"} onClick={() => setTab("login")}>
            Masuk
          </button>
          <button type="button" className={tab === "register" ? "tab active" : "tab"} onClick={() => setTab("register")}>
            Daftar
          </button>
        </div>

        <form onSubmit={submit} className="stack">
          <div className="field">
            <label htmlFor="username">Username</label>
            <input
              id="username"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              pattern="[A-Za-z0-9_.]{3,20}"
              required
              placeholder="mis. budi_cpns"
            />
            <p className="hint">3–20 karakter: huruf, angka, titik, garis bawah.</p>
          </div>

          {tab === "register" ? (
            <div className="field">
              <label htmlFor="display-name">Nama tampilan (opsional)</label>
              <input
                id="display-name"
                className="input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={40}
                placeholder="Nama yang tampil di peringkat"
              />
            </div>
          ) : null}

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={tab === "login" ? "current-password" : "new-password"}
              minLength={8}
              required
              placeholder="Minimal 8 karakter"
            />
          </div>

          {error ? <p className="error small">{error}</p> : null}

          <button className="btn btn-primary btn-lg" type="submit" disabled={busy}>
            {busy ? "Memproses…" : tab === "login" ? "Masuk" : "Daftar"}
          </button>
        </form>

        <div className="or">
          <span>atau</span>
        </div>

        <button type="button" className="btn btn-google" onClick={google} disabled={!googleReady}>
          Lanjut dengan Google
        </button>
        {!googleReady ? (
          <p className="hint">
            Login Google butuh GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET di server. Tanpa itu, pakai username dan
            password.
          </p>
        ) : null}
      </section>
    </div>
  );
}
