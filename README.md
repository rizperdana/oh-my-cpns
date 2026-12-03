# Oh My CPNS

Latihan dan persiapan seleksi CPNS 2026: cari formasi, pahami alur seleksi, kerjakan
soal SKD/SKB, dan bersaing di papan peringkat.

Live: <https://oh-my-cpns.anonmail56671121.workers.dev>

## Fitur

- **Formasi** — 20.331 formasi CPNS 2026 (132.498 kursi terpublikasi dari 22 instansi;
  total nasional 154.052) dari API rekrutmen BKN
  (`api-rekrutmen.bkn.go.id/portal/api/spf`): instansi, jabatan, kualifikasi pendidikan,
  unit penempatan, kuota per jenis formasi, **rentang gaji**, batas usia, uraian tugas,
  dan daftar dokumen persyaratan. Filter tersedia per instansi, jenjang, rumpun SKB, dan
  **jurusan** (exact match dari data formasi di bundel worker). Hasil ekstraksi PDF
  pengumuman instansi tetap tersimpan di `data/formations/` sebagai cadangan
  (`data/extraction-report.md`).
- **Pelamar & peluang** — angka BKN per 1 Des 2026 09.49 WIB (297.061 terdaftar,
  65.389 submit) dipetakan ke tiap formasi proporsional dari pola pelamar CPNS 2024
  per instansi. Kartu dan halaman detail menampilkan pelamar, submit, rasio kursi,
  dan perkiraan peluang; urutkan lewat "Peluang terbesar" atau "Pelamar terbanyak".
  Proyeksi akhir (rentang ± pelamar) tetap memakai model 2024
  (`scripts/estimate_demand.py`, `data/demand-2024.json`) karena BKN tidak merilis
  angka per jabatan.
- **Alur CPNS** — 10 tahap dari pengumuman sampai pengangkatan, jadwal resmi
  25 Nov 2026 – 22 Mei 2027, ambang batas, dan FAQ singkat.
- **Latihan & Ujian** — SKD (TWK 30 / TIU 35 / TKP 45, 100 menit) dan SKB 40 soal
  (30 soal rumpun formasi + 10 soal lintas rumpun). Opsi jawaban diacak per percobaan.
- **Latihan cepat** (`/dril`) — 10 soal per bagian, jawaban dan pembahasan langsung
  terbuka, tanpa menulis baris D1 dan tanpa masuk peringkat. SKB mengikuti rumpun
  jabatan yang dipilih.
- **Shortlist formasi** — tanda bintang pada daftar formasi disimpan di
  `localStorage` perangkat (maksimal 200), lalu bisa disaring lewat chip
  `★ Shortlist`. Tidak perlu akun dan tidak menulis D1.
- **Papan peringkat** — skor tertinggi per mode dan kelompok.
- **Deteksi kecurangan** — 11 sinyal (pindah tab, salin-tempel, waktu tak wajar, …)
  ditandai saat submit; pelamar memilih hasilnya masuk peringkat atau latihan biasa.
- **Pengerasan** — header keamanan (CSP, HSTS, nosniff, frame-ancestors) untuk SPA
  dan API, pembatas laju per IP pada login, pendaftaran, pembuatan ujian, dan latihan
  cepat, serta pesan ramah saat kuota tulis D1 harian habis.

## Tumpukan

Cloudflare Workers (Hono) + React 19/Vite. Autentikasi: username/password
(PBKDF2 210k, cookie sesi) atau Google OAuth.

Data formasi (20.331 baris hasil scrape SSCASN) ikut bundel worker, bukan D1 — D1
hanya menyimpan akun, sesi, percobaan, dan papan peringkat.

```
worker/      API: auth, scoring, bank soal, routing
src/         SPA React
data/        bank soal, alur seleksi, hasil scrape formasi
scripts/     scrape_formations.py, estimate_demand.py, extract_formations.py, ocr_pdf.sh
migrations/  skema D1 (akun, sesi, percobaan)
```

## Jalankan lokal

```bash
npm install
npx wrangler d1 execute oh-my-cpns --local --file=migrations/0001_init.sql
python3 scripts/scrape_formations.py   # segarkan data/formations.json
npm run dev:worker     # API di :8787
npm run dev            # SPA di :5173
```

## Deploy

```bash
npx wrangler d1 execute oh-my-cpns --remote --file=migrations/0001_init.sql
npm run deploy
```

Google OAuth (opsional):

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

Redirect URI: `https://oh-my-cpns.anonmail56671121.workers.dev/api/auth/google/callback`.

## Skor

TWK benar 5 (maks 150), TIU benar 5 (maks 175), TKP bobot 1–5 (maks 225) → maksimum 550.
Ambang batas umum: TWK 65, TIU 80, TKP 166, total 311.
