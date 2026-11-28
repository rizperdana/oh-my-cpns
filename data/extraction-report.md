# Laporan Ekstraksi Formasi

Sumber: 17 PDF di `~/Documents/CCCPPNNSSSS` (pengumuman resmi instansi + jadwal BKN).
Alat: `scripts/extract_formations.py` (pdfplumber, teks vektor) dan `scripts/ocr_pdf.sh`
(pdftoppm + tesseract `ind`, untuk PDF hasil pindai).

## Hasil per instansi

| Instansi | Baris formasi | Total kuota | Metode | Catatan |
|---|---:|---:|---|---|
| Kemenhut (rincian) | 3.206 | 33.870 | teks | total per jabatan cocok dengan ringkasan (Manggala Agni 3.825/1.640, Polhut 10.214/7.606/6.050) |
| MA | 18 | 4.430 | teks | total persis sama dengan pengumuman |
| BPKP | 554 | 2.007 | teks | total persis sama dengan pengumuman |
| BPK | 40 | 1.172 | teks | 1.172 dari 1.199 kuota (97,7%) |
| Kemenkum | 14 | 1.117 | teks | sebagian baris gabungan per unit |
| Kementerian HAM | 8 | 1.000 | teks | ringkasan per unit |
| POLRI | 597 | 742 | teks | hanya formasi tenaga teknis yang dirinci di PDF |
| Kejagung | 21 | 280 | teks | ringkasan per jabatan |
| BSSN | 1 | 200 | teks | satu baris gabungan |
| Kemenkop | 100 | 166 | teks | kualifikasi per baris, kuota parsial |
| **Total** | **4.559** | **44.984** | | |

## Belum masuk

| PDF | Halaman | Kenapa tidak masuk |
|---|---|---|
| Formasi IMIPAS 2026 | 513 (pindai 200 dpi) | Lampiran berupa tabel pindai berkolom rapat. OCR `ind` menghasilkan teks tak terbaca bahkan setelah autocontrast + binarisasi + upscale 2×; yang terbaca hanya nama jabatan/unit, kolom kuota hilang. |
| Formasi KemenKeu 2026 | 39 (pindai 200 dpi) | Sama: enam halaman pertama salinan keputusan, tabel lampiran tidak terbaca mesin. |
| Formasi Kejagung (Penempatan) | 10 (pindai, tabel rotasi) | Rincian penempatan per wilayah untuk 280 kuota yang sudah tercatat di `kejagung.json`. |
| KUALDIK Kemenkes | 3 | Hanya kualifikasi pendidikan, tanpa kuota. |
| Buku Panduan SSCASN, Jadwal Seleksi | — | Dipakai untuk `data/flow.json`, bukan formasi. |

Baris yang tidak lolos verifikasi tidak dimasukkan: lebih baik kosong daripada
angka karangan. Pipeline OCR ada di `scripts/ocr_pdf.sh`; bila PDF pindai diganti
versi digital, cukup tambah adapter pdfplumber.

## Batasan

- Angka kuota diambil dari kolom "Jumlah"/total tiap baris; bila PDF hanya memuat
  ringkasan per jabatan (Kejagung, BSSN, HAM), satu baris mewakili beberapa unit kerja.
- Baris subtotal (`Total`, `Jumlah`) dibuang agar tidak menggandakan kuota.
- Kuota > 300 pada satu baris dianggap artefak penggabungan halaman dan dibuang
  (khusus rincian Kemenhut).

## Ulang

```bash
python3 scripts/extract_formations.py            # semua adapter teks
python3 scripts/extract_formations.py bpkp ma    # sebagian
node scripts/build-seed.mjs                      # -> migrations/0002_seed.sql
```
