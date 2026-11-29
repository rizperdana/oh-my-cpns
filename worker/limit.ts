/**
 * Pembatas laju sederhana di memori isolate.
 *
 * Workers bisa menjalankan banyak isolate, jadi batas ini bersifat upaya terbaik
 * per isolate — cukup untuk menahan skrip brutal pada satu koneksi, bukan
 * pengganti Cloudflare Rate Limiting bila serangan tersebar.
 */
const buckets = new Map<string, { n: number; reset: number }>();

export function allow(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (buckets.size > 4000) {
    for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
    if (buckets.size > 8000) buckets.clear();
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset <= now) {
    buckets.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  bucket.n += 1;
  return bucket.n <= limit;
}

export function clientIp(headers: { get(name: string): string | null }): string {
  return headers.get("cf-connecting-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
