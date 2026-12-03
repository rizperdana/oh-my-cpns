import { useId } from "react";
import type { SVGProps } from "react";

type Props = SVGProps<SVGSVGElement>;

export default function StudyIllustration({ className, ...rest }: Props) {
  const bgId = `si-bg-${useId().replace(/:/g, "")}`;

  return (
    <svg
      className={className}
      viewBox="0 0 360 260"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
      {...rest}
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--accent-soft)" />
          <stop offset="100%" stopColor="var(--surface)" />
        </linearGradient>
      </defs>

      <rect x="4" y="4" width="352" height="252" rx="30" fill={`url(#${bgId})`} />
      <circle cx="310" cy="42" r="58" fill="var(--accent)" opacity="0.05" />
      <circle cx="306" cy="52" r="46" fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="3 7" opacity="0.25" />

      {/* kartu rencana belajar */}
      <rect x="78" y="60" width="168" height="164" rx="16" fill="var(--border)" opacity="0.5" />
      <g transform="rotate(-2 158 140)">
        <rect x="70" y="50" width="168" height="164" rx="16" fill="var(--surface)" stroke="var(--border)" />
        <rect x="86" y="66" width="44" height="7" rx="3.5" fill="var(--accent)" />
        <rect x="86" y="84" width="118" height="9" rx="4.5" fill="var(--fg)" opacity="0.75" />
        <rect x="86" y="100" width="82" height="7" rx="3.5" fill="var(--muted)" opacity="0.3" />

        {[124, 150, 176].map((y, i) => (
          <g key={y}>
            <circle cx="93" cy={y} r="8" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.4" />
            <path d={`M89 ${y} l3 3 l5-6`} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="108" y={y - 3} width={i === 2 ? 82 : 112} height="6" rx="3" fill="var(--surface-2)" />
          </g>
        ))}

        <rect x="86" y="192" width="136" height="8" rx="4" fill="var(--surface-2)" />
        <rect x="86" y="192" width="98" height="8" rx="4" fill="var(--accent)" opacity="0.9" />
      </g>

      {/* cincin progres */}
      <circle cx="282" cy="88" r="33" fill="var(--surface)" stroke="var(--border)" />
      <circle cx="282" cy="88" r="23" fill="none" stroke="var(--surface-2)" strokeWidth="7" />
      <circle
        cx="282"
        cy="88"
        r="23"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray="104 145"
        transform="rotate(-90 282 88)"
      />
      <path d="M282 79l3 6 6 1-4.5 4.3 1 6-5.5-3-5.5 3 1-6-4.5-4.3 6-1z" fill="var(--accent)" />

      {/* kartu ringkasan */}
      <rect x="240" y="172" width="96" height="64" rx="14" fill="var(--surface)" stroke="var(--border)" />
      <line x1="256" y1="220" x2="322" y2="220" stroke="var(--border)" />
      <rect x="256" y="204" width="10" height="16" rx="3" fill="var(--accent)" opacity="0.85" />
      <rect x="274" y="194" width="10" height="26" rx="3" fill="var(--success)" opacity="0.8" />
      <rect x="292" y="186" width="10" height="34" rx="3" fill="var(--warning)" opacity="0.8" />
      <rect x="310" y="198" width="10" height="22" rx="3" fill="var(--accent)" opacity="0.4" />

      {/* aksen dekoratif */}
      <path d="M54 32l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="var(--accent)" opacity="0.3" />
      <circle cx="58" cy="84" r="6" fill="var(--accent)" opacity="0.18" />
      <circle cx="322" cy="156" r="4" fill="var(--warning)" opacity="0.7" />
      <path d="M64 166v12M58 172h12" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" opacity="0.35" />
    </svg>
  );
}
