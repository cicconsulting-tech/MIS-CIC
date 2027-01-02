-- Konfigurasi aplikasi (docs/02-database/DATA_DICTIONARY.md#app_settings). Pemakai pertamanya
-- pengaturan halaman depan, FR-LND-01. Tanpa izin baru: memakai master-data.manage.
-- Hanya menambah tabel, jadi Worker versi sebelumnya tetap berjalan.
CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL CHECK (json_valid(value_json)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_by TEXT REFERENCES users (id),
  updated_at INTEGER NOT NULL
);

-- Belum diatur: halaman depan tetap memakai teks bawaan.
INSERT INTO app_settings (key, value_json, updated_at) VALUES ('landing', '{}', 0);
