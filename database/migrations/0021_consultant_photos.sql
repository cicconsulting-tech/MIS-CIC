-- Foto profil konsultan. Berkasnya di penyimpanan media (Cloudinary); di sini hanya penunjuknya.
-- Tidak ada isi gambar dan tidak ada URL bertanda tangan. Hanya menambah tabel: consultants tidak
-- berubah, jadi Worker versi sebelumnya tetap berjalan.
CREATE TABLE consultant_photos (
  id TEXT PRIMARY KEY,
  consultant_id TEXT NOT NULL REFERENCES consultants (id),
  -- pending: izin unggah sudah diberikan. active: foto sekarang. retired: menunggu dihapus.
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'retired')),
  public_id TEXT NOT NULL UNIQUE,
  base_url TEXT NOT NULL,
  asset_id TEXT UNIQUE,
  format TEXT,
  width INTEGER,
  height INTEGER,
  bytes INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (status <> 'active' OR (asset_id IS NOT NULL AND format IS NOT NULL
    AND width IS NOT NULL AND height IS NOT NULL AND bytes IS NOT NULL))
);

-- Paling banyak satu foto yang berlaku per konsultan, juga bila dua unggahan selesai bersamaan.
CREATE UNIQUE INDEX ux_consultant_photos_active ON consultant_photos (consultant_id)
  WHERE status = 'active';
CREATE INDEX ix_consultant_photos_recent ON consultant_photos (consultant_id, created_at);
CREATE INDEX ix_consultant_photos_cleanup ON consultant_photos (updated_at)
  WHERE status <> 'active';
