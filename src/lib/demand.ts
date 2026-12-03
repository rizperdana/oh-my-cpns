import type { Formation } from "./types";

/** Label + kelas badge untuk tekanan pelamar (dari estimasi kursi/pelamar). */
export const DEMAND: Record<string, { label: string; badge: string }> = {
  padat: { label: "Padat", badge: "badge-cheat" },
  sedang: { label: "Sedang", badge: "badge-warn" },
  sepi: { label: "Sepi", badge: "badge-clean" },
};

export function demandBadge(demand: Formation["demand"]) {
  return demand ? DEMAND[demand] ?? null : null;
}

/** Rasio kursi vs pelamar; kalau kursi lebih banyak, tampilkan kursi/pelamar. */
export function oddsText(odds: number | null): string {
  if (!odds || odds <= 0) return "-";
  const perSeat = 1 / odds;
  if (perSeat < 1) {
    const seats = odds >= 10 ? Math.round(odds) : odds.toFixed(1).replace(".", ",");
    return `${seats} kursi/pelamar`;
  }
  return `1 : ${perSeat >= 10 ? Math.round(perSeat) : perSeat.toFixed(1).replace(".", ",")}`;
}

/** Perkiraan peluang lolos jika semua pelamar bersaing acak untuk satu kursi. */
export function chanceText(odds: number | null): string {
  if (!odds || odds <= 0) return "-";
  const pct = Math.min(100, odds * 100);
  return `${pct >= 10 ? Math.round(pct) : pct.toFixed(1).replace(".", ",")}%`;
}
