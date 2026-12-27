-- Role akun tidak boleh melintasi pintu internal dan member.
ALTER TABLE roles ADD COLUMN realm TEXT NOT NULL DEFAULT 'internal'
  CHECK (realm IN ('internal', 'member'));

CREATE TRIGGER user_roles_realm_insert BEFORE INSERT ON user_roles
WHEN (SELECT realm FROM users WHERE id = NEW.user_id) <>
     (SELECT realm FROM roles WHERE id = NEW.role_id)
BEGIN SELECT RAISE(ABORT, 'user_role_realm_mismatch'); END;

CREATE TRIGGER user_roles_realm_update BEFORE UPDATE OF user_id, role_id ON user_roles
WHEN (SELECT realm FROM users WHERE id = NEW.user_id) <>
     (SELECT realm FROM roles WHERE id = NEW.role_id)
BEGIN SELECT RAISE(ABORT, 'user_role_realm_mismatch'); END;

CREATE TRIGGER users_realm_immutable BEFORE UPDATE OF realm ON users
WHEN NEW.realm <> OLD.realm
BEGIN SELECT RAISE(ABORT, 'user_realm_immutable'); END;

CREATE TRIGGER roles_realm_immutable BEFORE UPDATE OF realm ON roles
WHEN NEW.realm <> OLD.realm
BEGIN SELECT RAISE(ABORT, 'role_realm_immutable'); END;

CREATE TRIGGER users_realm_replace BEFORE INSERT ON users
WHEN EXISTS (SELECT 1 FROM users WHERE id = NEW.id AND realm <> NEW.realm)
BEGIN SELECT RAISE(ABORT, 'user_realm_immutable'); END;

CREATE TRIGGER roles_realm_replace BEFORE INSERT ON roles
WHEN EXISTS (SELECT 1 FROM roles WHERE id = NEW.id AND realm <> NEW.realm)
BEGIN SELECT RAISE(ABORT, 'role_realm_immutable'); END;

CREATE TABLE members (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
  list_key TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(16))))
    CHECK (length(list_key) = 32 AND list_key NOT GLOB '*[^0-9a-f]*'),
  city_code TEXT NOT NULL REFERENCES cities(code),
  district_name TEXT NOT NULL,
  business_name TEXT NOT NULL,
  business_sector_option_id TEXT NOT NULL REFERENCES master_options(id),
  business_address TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX ix_members_city ON members(city_code);
CREATE INDEX ix_members_created ON members(created_at);

CREATE TRIGGER members_list_key_immutable BEFORE UPDATE OF list_key ON members
WHEN NEW.list_key <> OLD.list_key
BEGIN SELECT RAISE(ABORT, 'member_list_key_immutable'); END;

CREATE TABLE consent_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  purpose TEXT NOT NULL CHECK (purpose IN ('service_processing', 'public_profile', 'marketing')),
  policy_version TEXT NOT NULL,
  granted_at INTEGER NOT NULL,
  withdrawn_at INTEGER CHECK (withdrawn_at >= granted_at)
);
CREATE INDEX ix_consents_user ON consent_records(user_id, purpose);

CREATE TABLE member_registration (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  is_open INTEGER NOT NULL DEFAULT 0 CHECK (is_open IN (0, 1)),
  consent_version TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT REFERENCES users(id),
  updated_at INTEGER NOT NULL,
  CHECK (is_open = 0 OR (consent_version IS NOT NULL AND length(consent_version) > 0))
);
INSERT INTO member_registration (id, updated_at) VALUES (1, 0);

CREATE TABLE member_onboarding (
  token_hash TEXT PRIMARY KEY,
  google_sub TEXT,
  email TEXT,
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK (expires_at > issued_at),
  used_at INTEGER,
  CHECK ((used_at IS NULL AND google_sub IS NOT NULL AND email IS NOT NULL)
    OR (used_at IS NOT NULL AND google_sub IS NULL AND email IS NULL))
);
CREATE UNIQUE INDEX ux_member_onboarding_sub ON member_onboarding(google_sub) WHERE used_at IS NULL;
CREATE INDEX ix_member_onboarding_expiry ON member_onboarding(expires_at);

CREATE TABLE member_registration_attempts (
  google_sub_hash TEXT NOT NULL,
  attempt_on TEXT NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts BETWEEN 1 AND 5),
  PRIMARY KEY (google_sub_hash, attempt_on)
);
CREATE INDEX ix_member_attempts_on ON member_registration_attempts(attempt_on);

INSERT INTO roles (id, key, name, is_central, is_system, created_at, realm)
VALUES ('role-member', 'member', 'Member', 0, 1, 0, 'member');

INSERT INTO role_permissions (role_id, permission_key, scope) VALUES
  ('role-member', 'portal.profile', 'own'),
  ('role-super-admin', 'registration.manage', 'all'),
  ('role-super-admin', 'members.read', 'all'),
  ('role-super-admin', 'members.contact.read', 'all'),
  ('role-super-admin', 'members.manage', 'all'),
  ('role-management', 'members.read', 'all'),
  ('role-management', 'members.contact.read', 'all'),
  ('role-operations', 'members.read', 'all'),
  ('role-operations', 'members.contact.read', 'all'),
  ('role-operations', 'members.manage', 'all'),
  ('role-marketing', 'members.read', 'all');
