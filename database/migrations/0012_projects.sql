-- Ruang Proyek: proyek, anggota, dan delegasi data klien (SPRINT_MEMBER_PROJECT bagian 3).
-- P6-01 memakai proyek dan anggota. Delegasi dan catatan pembukaannya dipakai P6-02 dan P6-03;
-- tabelnya sudah ada di sini supaya akses selalu ikut mati bersama proyek dan keanggotaannya.

CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE CHECK (code GLOB 'CIC-PRJ-[0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9]*'),
  type TEXT NOT NULL CHECK (type IN ('assessment', 'engagement')),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 160),
  client_id TEXT NOT NULL REFERENCES clients (id),
  -- Hanya pendampingan, dan hanya ke assessment klien yang sama.
  origin_project_id TEXT REFERENCES projects (id) CHECK (origin_project_id IS NULL OR type = 'engagement'),
  status TEXT NOT NULL DEFAULT 'preparation'
    CHECK (status IN ('preparation', 'running', 'on_hold', 'completed', 'cancelled')),
  status_reason TEXT CHECK (length(trim(status_reason)) BETWEEN 1 AND 500),
  starts_on TEXT CHECK (starts_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  target_ends_on TEXT CHECK (target_ends_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  closed_at INTEGER,
  -- Konfirmasi administrasi untuk pendampingan (Q-55).
  admin_confirmed_by TEXT REFERENCES users (id),
  admin_confirmed_at INTEGER,
  admin_note TEXT CHECK (length(trim(admin_note)) BETWEEN 1 AND 500),
  admin_evidence_ref TEXT CHECK (length(trim(admin_evidence_ref)) BETWEEN 1 AND 500),
  idempotency_key TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users (id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK (target_ends_on IS NULL OR starts_on IS NULL OR target_ends_on >= starts_on),
  CHECK ((status IN ('completed', 'cancelled')) = (closed_at IS NOT NULL)),
  CHECK (status NOT IN ('on_hold', 'cancelled') OR status_reason IS NOT NULL),
  CHECK (type <> 'engagement' OR (admin_confirmed_by IS NOT NULL AND admin_confirmed_at IS NOT NULL
    AND admin_note IS NOT NULL))
);
-- Kiriman ulang dari pembuat yang sama tidak membuat proyek kedua.
CREATE UNIQUE INDEX ux_projects_request ON projects (created_by, idempotency_key);
CREATE INDEX ix_projects_created ON projects (created_at DESC, id DESC);
CREATE INDEX ix_projects_status ON projects (status, created_at DESC, id DESC);
CREATE INDEX ix_projects_client ON projects (client_id);

CREATE TRIGGER projects_start_in_preparation BEFORE INSERT ON projects
WHEN NEW.status <> 'preparation'
BEGIN
  SELECT RAISE(ABORT, 'project_must_start_in_preparation');
END;
CREATE TRIGGER projects_origin_checked BEFORE INSERT ON projects
WHEN NEW.origin_project_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM projects WHERE id = NEW.origin_project_id AND client_id = NEW.client_id
    AND type = 'assessment')
BEGIN
  SELECT RAISE(ABORT, 'project_origin_mismatch');
END;
CREATE TRIGGER projects_origin_fixed BEFORE UPDATE OF id, code, type, client_id, origin_project_id,
  admin_confirmed_by, admin_confirmed_at, admin_note, admin_evidence_ref, idempotency_key,
  created_by, created_at ON projects
BEGIN
  SELECT RAISE(ABORT, 'project_origin_is_fixed');
END;
CREATE TRIGGER projects_closed_fixed BEFORE UPDATE ON projects WHEN OLD.closed_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'project_is_closed');
END;
CREATE TRIGGER projects_kept BEFORE DELETE ON projects
BEGIN
  SELECT RAISE(ABORT, 'project_is_kept');
END;

-- Peran proyek, terpisah dari peran sistem. Haknya ada di kode; menambah peran cukup menambah baris.
CREATE TABLE project_roles (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL
);
INSERT INTO project_roles (key, name) VALUES
  ('lead', 'Ketua'),
  ('consultant', 'Konsultan'),
  ('qa', 'QA');

-- Baris lama ditutup dan baris baru dibuat, jadi riwayat keluar masuk dan perannya tersimpan.
CREATE TABLE project_members (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects (id),
  user_id TEXT NOT NULL REFERENCES users (id),
  project_role TEXT NOT NULL REFERENCES project_roles (key),
  added_by TEXT NOT NULL REFERENCES users (id),
  joined_at INTEGER NOT NULL,
  left_at INTEGER
);
CREATE UNIQUE INDEX ux_project_member_active ON project_members (project_id, user_id)
  WHERE left_at IS NULL;
CREATE UNIQUE INDEX ux_project_lead_active ON project_members (project_id)
  WHERE project_role = 'lead' AND left_at IS NULL;
CREATE INDEX ix_project_members_user ON project_members (user_id, project_id) WHERE left_at IS NULL;

CREATE TRIGGER project_members_checked BEFORE INSERT ON project_members
BEGIN
  SELECT RAISE(ABORT, 'project_is_closed')
  WHERE EXISTS (SELECT 1 FROM projects WHERE id = NEW.project_id AND closed_at IS NOT NULL);
  SELECT RAISE(ABORT, 'project_member_not_internal')
  WHERE EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND realm <> 'internal');
END;
CREATE TRIGGER project_members_fixed BEFORE UPDATE ON project_members
BEGIN
  SELECT RAISE(ABORT, 'project_member_is_fixed')
  WHERE OLD.left_at IS NOT NULL OR NEW.left_at IS NULL
    OR NEW.id <> OLD.id OR NEW.project_id <> OLD.project_id OR NEW.user_id <> OLD.user_id
    OR NEW.project_role <> OLD.project_role OR NEW.added_by <> OLD.added_by
    OR NEW.joined_at <> OLD.joined_at;
  SELECT RAISE(ABORT, 'project_is_closed')
  WHERE EXISTS (SELECT 1 FROM projects WHERE id = OLD.project_id AND closed_at IS NOT NULL);
END;
CREATE TRIGGER project_members_kept BEFORE DELETE ON project_members
BEGIN
  SELECT RAISE(ABORT, 'project_member_is_kept');
END;

-- Mengubah kelompok berarti mencabut delegasi lama dan membuat yang baru, supaya riwayatnya utuh.
CREATE TABLE client_delegations (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients (id),
  user_id TEXT NOT NULL REFERENCES users (id),
  project_id TEXT NOT NULL REFERENCES projects (id),
  grant_reason TEXT NOT NULL CHECK (length(trim(grant_reason)) BETWEEN 1 AND 500),
  granted_by TEXT NOT NULL REFERENCES users (id),
  granted_at INTEGER NOT NULL,
  expires_at INTEGER CHECK (expires_at > granted_at),
  revoked_at INTEGER,
  -- NULL bila berakhir sendiri bersama proyek atau keanggotaannya.
  revoked_by TEXT REFERENCES users (id),
  revoke_reason TEXT CHECK (length(trim(revoke_reason)) BETWEEN 1 AND 500)
);
CREATE UNIQUE INDEX ux_delegations_active ON client_delegations (user_id, client_id, project_id)
  WHERE revoked_at IS NULL;
CREATE INDEX ix_delegations_project ON client_delegations (project_id) WHERE revoked_at IS NULL;

CREATE TRIGGER client_delegations_checked BEFORE INSERT ON client_delegations
WHEN NOT EXISTS (
  SELECT 1 FROM projects p JOIN project_members m ON m.project_id = p.id
  WHERE p.id = NEW.project_id AND p.client_id = NEW.client_id AND p.closed_at IS NULL
    AND m.user_id = NEW.user_id AND m.left_at IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'delegation_needs_active_member');
END;
CREATE TRIGGER client_delegations_fixed BEFORE UPDATE ON client_delegations
WHEN OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL
  OR NEW.id <> OLD.id OR NEW.client_id <> OLD.client_id OR NEW.user_id <> OLD.user_id
  OR NEW.project_id <> OLD.project_id OR NEW.grant_reason <> OLD.grant_reason
  OR NEW.granted_by <> OLD.granted_by OR NEW.granted_at <> OLD.granted_at
  OR NEW.expires_at IS NOT OLD.expires_at
BEGIN
  SELECT RAISE(ABORT, 'delegation_is_fixed');
END;
CREATE TRIGGER client_delegations_kept BEFORE DELETE ON client_delegations
BEGIN
  SELECT RAISE(ABORT, 'delegation_is_kept');
END;

-- Keuangan klien tidak pernah bisa didelegasikan (Q-50).
CREATE TABLE client_delegation_groups (
  delegation_id TEXT NOT NULL REFERENCES client_delegations (id),
  field_group TEXT NOT NULL
    CHECK (field_group IN ('identity', 'business', 'staffing', 'operations', 'performance')),
  PRIMARY KEY (delegation_id, field_group)
) WITHOUT ROWID;
CREATE TRIGGER client_delegation_groups_checked BEFORE INSERT ON client_delegation_groups
WHEN EXISTS (SELECT 1 FROM client_delegations WHERE id = NEW.delegation_id AND revoked_at IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'delegation_is_fixed');
END;
CREATE TRIGGER client_delegation_groups_fixed BEFORE UPDATE ON client_delegation_groups
BEGIN
  SELECT RAISE(ABORT, 'delegation_is_fixed');
END;
CREATE TRIGGER client_delegation_groups_kept BEFORE DELETE ON client_delegation_groups
BEGIN
  SELECT RAISE(ABORT, 'delegation_is_kept');
END;

-- Lewat jalan mana pun proyek ditutup atau anggota keluar, akses datanya mati saat itu juga.
CREATE TRIGGER projects_close_delegations AFTER UPDATE OF closed_at ON projects
WHEN NEW.closed_at IS NOT NULL
BEGIN
  UPDATE client_delegations SET revoked_at = NEW.closed_at
  WHERE project_id = NEW.id AND revoked_at IS NULL;
END;
CREATE TRIGGER project_members_leave_delegations AFTER UPDATE OF left_at ON project_members
BEGIN
  UPDATE client_delegations SET revoked_at = NEW.left_at
  WHERE project_id = NEW.project_id AND user_id = NEW.user_id AND revoked_at IS NULL;
END;

-- Penanda pembukaan data: satu per orang, proyek, klien, kelompok, dan hari WIB (Q-52).
CREATE TABLE client_access_days (
  user_id TEXT NOT NULL REFERENCES users (id),
  project_id TEXT NOT NULL REFERENCES projects (id),
  client_id TEXT NOT NULL REFERENCES clients (id),
  field_group TEXT NOT NULL
    CHECK (field_group IN ('identity', 'business', 'staffing', 'operations', 'performance')),
  day_on TEXT NOT NULL CHECK (day_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  opened_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, project_id, client_id, field_group, day_on)
) WITHOUT ROWID;
CREATE TRIGGER client_access_days_kept BEFORE DELETE ON client_access_days
BEGIN
  SELECT RAISE(ABORT, 'access_day_is_kept');
END;

INSERT INTO role_permissions (role_id, permission_key, scope) VALUES
  ('role-super-admin', 'projects.read', 'all'),
  ('role-super-admin', 'projects.manage', 'all'),
  ('role-super-admin', 'clients.delegate', 'all'),
  ('role-operations', 'projects.read', 'all'),
  ('role-operations', 'projects.manage', 'all'),
  ('role-operations', 'clients.delegate', 'all'),
  ('role-management', 'projects.read', 'all'),
  ('role-marketing', 'projects.read', 'all'),
  ('role-qa', 'projects.read', 'assigned'),
  ('role-consultant', 'projects.read', 'assigned');
