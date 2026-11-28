-- Oh My CPNS — detail formasi dari API SSCASN (gaji, usia, uraian tugas, syarat)
ALTER TABLE formations ADD COLUMN salary_min INTEGER;
ALTER TABLE formations ADD COLUMN salary_max INTEGER;
ALTER TABLE formations ADD COLUMN usia_min INTEGER;
ALTER TABLE formations ADD COLUMN usia_max INTEGER;
ALTER TABLE formations ADD COLUMN jenis_formasi TEXT;
ALTER TABLE formations ADD COLUMN jobdesc TEXT;
ALTER TABLE formations ADD COLUMN requirements TEXT;
ALTER TABLE formations ADD COLUMN source TEXT;
CREATE INDEX IF NOT EXISTS idx_formations_salary ON formations(salary_max DESC);
