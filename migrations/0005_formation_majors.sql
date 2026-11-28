-- Oh My CPNS — satu baris per (formasi, jurusan) supaya filter jurusan bisa
-- exact-match. Kolom education menyimpan 24 jurusan rata-rata dalam satu string
-- ber-"·", jadi LIKE '%S-1 HUKUM%' juga menangkap "S-1 HUKUM ADAT" dan sejenisnya.
CREATE TABLE IF NOT EXISTS formation_majors (
  formation_id TEXT NOT NULL,
  major TEXT NOT NULL,
  PRIMARY KEY (formation_id, major)
);
CREATE INDEX IF NOT EXISTS idx_formation_majors_major ON formation_majors(major);
