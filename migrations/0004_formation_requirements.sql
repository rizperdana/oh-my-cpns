-- Oh My CPNS — syarat dokumen dinormalisasi: 31 set dipakai bersama 5.333 formasi.
-- Menyimpan salinan teks syarat di tiap baris formasi membuat seed 11 MB dan
-- satu perintah INSERT melewati batas panjang statement D1 (SQLITE_TOOBIG).
CREATE TABLE IF NOT EXISTS formation_requirements (
  id TEXT PRIMARY KEY,
  items TEXT NOT NULL
);
ALTER TABLE formations ADD COLUMN requirements_id TEXT;
CREATE INDEX IF NOT EXISTS idx_formations_req ON formations(requirements_id);
