# Oh My CPNS

Latihan dan persiapan seleksi CPNS 2026: cari formasi, pahami alur seleksi, kerjakan
soal SKD/SKB, dan bersaing di papan peringkat.

Live: <https://oh-my-cpns.anonmail56671121.workers.dev>

## Fitur

- **Formasi** — 5.333 formasi CPNS 2026 dari API portal SSCASN
  (`api-rekrutmen.bkn.go.id/portal/api/spf`): instansi, jabatan, kualifikasi pendidikan,
  unit penempatan, kuota per jenis formasi, **rentang gaji**, batas usia, uraian tugas,
  dan daftar dokumen persyaratan. Filter tersedia per instansi, jenjang, rumpun SKB, dan
  **jurusan** (1.338 program studi, exact match lewat tabel `formation_majors`). Hasil
  ekstraksi PDF pengumuman instansi tetap tersimpan di `data/formations/` sebagai
  cadangan (`data/extraction-report.md`).
- **Alur CPNS** — 10 tahap dari pengumuman sampai pengangkatan, jadwal resmi
  25 Nov 2026 – 22 Mei 2027, ambang batas, dan FAQ singkat.
- **Latihan & Ujian** — SKD (TWK 30 / TIU 35 / TKP 45, 100 menit) dan SKB 40 soal
  (30 soal rumpun formasi + 10 soal lintas rumpun). Opsi jawaban diacak per percobaan.
- **Papan peringkat** — skor tertinggi per mode dan kelompok.
- **Deteksi kecurangan** — 11 sinyal (pindah tab, salin-tempel, waktu tak wajar, …)
  ditandai saat submit; pelamar memilih hasilnya masuk peringkat atau latihan biasa.

## Tumpukan

Cloudflare Workers (Hono) + D1 + React 19/Vite. Autentikasi: username/password
(PBKDF2 210k, cookie sesi) atau Google OAuth.

```
worker/      API: auth, scoring, bank soal, routing
src/         SPA React
data/        bank soal, alur seleksi, hasil ekstraksi formasi
scripts/     extract_formations.py, build-seed.mjs, ocr_pdf.sh
migrations/  skema D1 + seed
```

## Jalankan lokal

```bash
npm install
python3 scripts/extract_formations.py   # butuh PDF di ~/Documents/CCCPPNNSSSS
node scripts/build-seed.mjs
npx wrangler d1 execute oh-my-cpns --local --file=migrations/0001_init.sql
npx wrangler d1 execute oh-my-cpns --local --file=migrations/0002_seed.sql
npm run dev:worker     # API di :8787
npm run dev            # SPA di :5173
```

## Deploy

```bash
npx wrangler d1 execute oh-my-cpns --remote --file=migrations/0001_init.sql
node scripts/build-seed.mjs
npx wrangler d1 execute oh-my-cpns --remote --file=migrations/0002_seed.sql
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
