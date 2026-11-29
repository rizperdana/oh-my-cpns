import { NavLink, Link } from "react-router-dom";
import type { ReactNode } from "react";
import { useAuth } from "../lib/auth";

const NAV = [
  { to: "/formasi", label: "Formasi" },
  { to: "/alur", label: "Alur CPNS" },
  { to: "/latihan", label: "Latihan" },
  { to: "/dril", label: "Dril cepat" },
  { to: "/peringkat", label: "Peringkat" },
];

export default function Layout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Lewati ke konten
      </a>
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark">CPNS</span>
          <span className="brand-text">Oh My CPNS</span>
        </Link>
        <nav className="nav">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="topbar-right">
          {loading ? (
            <span className="muted small">memuat…</span>
          ) : user ? (
            <Link to="/profil" className="user-chip">
              {user.displayName || user.username}
            </Link>
          ) : (
            <Link to="/masuk" className="btn btn-ghost btn-sm">
              Masuk
            </Link>
          )}
        </div>
      </header>

      <main className="main" id="main" tabIndex={-1}>{children}</main>

      <footer className="footer">
        <div>
          <strong>Oh My CPNS</strong> — latihan SKD/SKB dan peta formasi CPNS {2026}.
        </div>
        <div className="muted small">
          Data formasi diambil dari pengumuman resmi instansi. Portal pendaftaran:{" "}
          <a href="https://sscasn.bkn.go.id/" target="_blank" rel="noreferrer">
            sscasn.bkn.go.id
          </a>
          . Situs ini bukan situs resmi BKN.
        </div>
      </footer>
    </div>
  );
}
