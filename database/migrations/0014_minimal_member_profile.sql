CREATE TABLE members_minimal (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
  list_key TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(16))))
    CHECK (length(list_key) = 32 AND list_key NOT GLOB '*[^0-9a-f]*'),
  city_code TEXT REFERENCES cities(code),
  district_name TEXT,
  business_name TEXT,
  business_sector_option_id TEXT REFERENCES master_options(id),
  business_address TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
INSERT INTO members_minimal (id, user_id, list_key, city_code, district_name, business_name, business_sector_option_id, business_address, created_at, updated_at)
SELECT id, user_id, list_key, city_code, district_name, business_name, business_sector_option_id, business_address, created_at, updated_at FROM members;
DROP TABLE members;
ALTER TABLE members_minimal RENAME TO members;

CREATE INDEX ix_members_city ON members(city_code);
CREATE INDEX ix_members_created ON members(created_at);

CREATE TRIGGER members_list_key_immutable BEFORE UPDATE OF list_key ON members
WHEN NEW.list_key <> OLD.list_key
BEGIN SELECT RAISE(ABORT, 'member_list_key_immutable'); END;

ALTER TABLE member_onboarding ADD COLUMN google_name TEXT CHECK (used_at IS NULL OR google_name IS NULL);
