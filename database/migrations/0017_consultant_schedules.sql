-- Fondasi jadwal konsultan (T1): shift, jadwal mingguan, pengecualian, tanggal tutup, dan setelan.
-- Menit dihitung dari 00.00 WIB. Jam shift tidak diubah: nonaktifkan, lalu buat yang baru.
CREATE TABLE consultation_shifts (
  id TEXT NOT NULL PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 40),
  start_minute INTEGER NOT NULL CHECK (start_minute BETWEEN 0 AND 1410 AND start_minute % 30 = 0),
  end_minute INTEGER NOT NULL CHECK (end_minute BETWEEN 30 AND 1440 AND end_minute % 30 = 0),
  -- Hari berlakunya: bit 0 = Senin sampai bit 6 = Minggu.
  weekday_mask INTEGER NOT NULL DEFAULT 127 CHECK (weekday_mask BETWEEN 1 AND 127),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  sort_order INTEGER NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK (end_minute > start_minute)
);
INSERT INTO consultation_shifts (id, name, start_minute, end_minute, sort_order) VALUES
  ('shift-1', 'Shift 1', 420, 540, 1),
  ('shift-2', 'Shift 2', 540, 660, 2),
  ('shift-3', 'Shift 3', 660, 780, 3),
  ('shift-4', 'Shift 4', 780, 900, 4),
  ('shift-5', 'Shift 5', 900, 1020, 5);
CREATE TRIGGER consultation_shifts_hours_fixed
BEFORE UPDATE OF id, start_minute, end_minute ON consultation_shifts
BEGIN
  SELECT RAISE(ABORT, 'shift_hours_are_fixed');
END;

-- Tanpa baris di sini berarti konsultan belum pernah mengisi jadwalnya.
CREATE TABLE consultant_schedules (
  consultant_id TEXT NOT NULL PRIMARY KEY REFERENCES consultants (id),
  updated_by TEXT NOT NULL REFERENCES users (id),
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE consultant_weekly_shifts (
  consultant_id TEXT NOT NULL REFERENCES consultant_schedules (consultant_id),
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  shift_id TEXT NOT NULL REFERENCES consultation_shifts (id),
  PRIMARY KEY (consultant_id, weekday, shift_id)
) WITHOUT ROWID;

-- Tanpa kolom alasan: alasan cuti bisa bersifat pribadi dan tidak dibutuhkan.
CREATE TABLE consultant_date_exceptions (
  id TEXT NOT NULL PRIMARY KEY,
  consultant_id TEXT NOT NULL REFERENCES consultants (id),
  kind TEXT NOT NULL CHECK (kind IN ('unavailable', 'available')),
  starts_on TEXT NOT NULL CHECK (starts_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ends_on TEXT NOT NULL CHECK (ends_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  -- NULL berarti sepanjang hari.
  shift_id TEXT REFERENCES consultation_shifts (id),
  created_by TEXT NOT NULL REFERENCES users (id),
  created_at INTEGER NOT NULL,
  revoked_at INTEGER,
  CHECK (ends_on >= starts_on)
);
CREATE INDEX ix_date_exceptions_consultant ON consultant_date_exceptions (consultant_id, ends_on)
  WHERE revoked_at IS NULL;

CREATE TABLE scheduling_closed_dates (
  closed_on TEXT NOT NULL PRIMARY KEY
    CHECK (closed_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  label TEXT NOT NULL CHECK (length(trim(label)) BETWEEN 2 AND 80),
  created_by TEXT NOT NULL REFERENCES users (id),
  created_at INTEGER NOT NULL
);

-- Satu baris. Mengubahnya hanya berlaku untuk tawaran berikutnya.
CREATE TABLE scheduling_settings (
  id INTEGER NOT NULL PRIMARY KEY CHECK (id = 1),
  offer_hold_hours INTEGER NOT NULL DEFAULT 48 CHECK (offer_hold_hours BETWEEN 1 AND 168),
  updated_by TEXT REFERENCES users (id),
  updated_at INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1
);
INSERT INTO scheduling_settings (id) VALUES (1);

-- Sengaja tanpa role_permissions: izinnya menunggu stakeholder (T11).
