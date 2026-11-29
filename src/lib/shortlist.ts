import { useEffect, useState } from "react";

const KEY = "omcpns.shortlist";
const EVENT = "omcpns-shortlist";

export function readShortlist(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string").slice(0, 200) : [];
  } catch {
    return [];
  }
}

function write(ids: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* mode privat / kuota penuh: shortlist tetap hidup selama tab terbuka */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function toggleShortlist(id: string): string[] {
  const ids = readShortlist();
  const next = ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids].slice(0, 200);
  write(next);
  return next;
}

/** Daftar formasi yang disimpan peserta; bertahan di perangkat, tanpa menulis D1. */
export function useShortlist() {
  const [ids, setIds] = useState<string[]>(() => readShortlist());
  useEffect(() => {
    const sync = () => setIds(readShortlist());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return ids;
}
