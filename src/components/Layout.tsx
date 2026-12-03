import { NavLink, Link } from "react-router-dom";
import type { ReactNode } from "react";
import { useAuth } from "../lib/auth";

const NAV = [
  { to: "/formasi", label: "Cari formasi" },
  { to: "/alur", label: "Tahapan CPNS" },
  { to: "/latihan", label: "Latihan soal" },
  { to: "/dril", label: "Latihan cepat" },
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
        <Link to="/" className="brand" aria-label="Oh My CPNS — beranda">
          <span className="brand-mark" aria-hidden="true">
            <svg className="brand-symbol" viewBox="0 0 24 24" fill="none">
              <path d="M5 18.5h14M7 16V9.5l5-3 5 3V16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M10 16v-3.5h4V16" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
              <path d="m9 8 1-2 2 1 2-1 1 2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="brand-text">Oh My CPNS<span className="brand-caption">Temani langkahmu menuju CPNS</span></span>
        </Link>
        <nav className="nav" aria-label="Navigasi utama">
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
          <strong>Oh My CPNS</strong>: latihan SKD/SKB dan peta formasi CPNS {2026}.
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
