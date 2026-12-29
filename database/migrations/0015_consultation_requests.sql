-- Pengajuan konsultasi dari portal member, 2A (FAST_DEVELOPMENT_PLAN; PHASE_4_PLAN P4-14).
-- Hanya menambah. Endpoint dan layarnya menyusul di 2B sampai 2D.

-- Layanan yang bisa diajukan (Q-37). Terpisah dari tahap CRM; keduanya tidak saling menentukan.
CREATE TABLE programs (
  -- SQLite menerima NULL di kunci utama teks, jadi NOT NULL ditulis.
  id TEXT NOT NULL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 80),
  is_requestable INTEGER NOT NULL DEFAULT 0 CHECK (is_requestable IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  sort_order INTEGER NOT NULL
);
INSERT INTO programs (id, key, name, is_requestable, sort_order) VALUES
  ('program-initial-consultation', 'initial_consultation', 'Konsultasi Awal', 1, 1),
  ('program-ibc', 'ibc', 'Initial Business Check', 1, 2),
  ('program-pre-assessment', 'pre_assessment', 'Pre-Assessment', 1, 3);

-- Akun member pemilik usaha; NULL bila kliennya dimasukkan Tim Pusat. Satu member paling banyak satu
-- klien (Q-19), juga saat dua pengajuan pertamanya bersamaan.
ALTER TABLE clients ADD COLUMN member_id TEXT REFERENCES members (id);
CREATE UNIQUE INDEX ux_clients_member ON clients (member_id) WHERE member_id IS NOT NULL;

CREATE TABLE consultation_requests (
  id TEXT NOT NULL PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members (id),
  client_id TEXT NOT NULL REFERENCES clients (id),
  program_id TEXT NOT NULL REFERENCES programs (id),
  -- Versi formulir di packages/contracts yang dipakai mengisi jawabannya.
  form_version TEXT NOT NULL CHECK (length(form_version) BETWEEN 1 AND 50),
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'in_review', 'scheduled', 'closed', 'cancelled')),
  idempotency_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
-- Kiriman ulang dari member yang sama tidak membuat pengajuan kedua.
CREATE UNIQUE INDEX ux_requests_key ON consultation_requests (member_id, idempotency_key);
CREATE INDEX ix_requests_status ON consultation_requests (status, created_at DESC, id DESC);
CREATE INDEX ix_requests_member ON consultation_requests (member_id, created_at DESC, id DESC);
CREATE INDEX ix_requests_client ON consultation_requests (client_id, created_at DESC);

CREATE TRIGGER consultation_requests_owner_checked BEFORE INSERT ON consultation_requests
WHEN NOT EXISTS (SELECT 1 FROM clients WHERE id = NEW.client_id AND member_id = NEW.member_id)
BEGIN
  SELECT RAISE(ABORT, 'request_owner_mismatch');
END;
CREATE TRIGGER consultation_requests_origin_fixed BEFORE UPDATE OF id, member_id, client_id,
  form_version, idempotency_key, created_at ON consultation_requests
BEGIN
  SELECT RAISE(ABORT, 'request_origin_is_fixed');
END;
-- Klien yang sudah punya pengajuan tidak bisa berpindah ke akun lain.
CREATE TRIGGER clients_member_fixed BEFORE UPDATE OF member_id ON clients
WHEN NEW.member_id IS NOT OLD.member_id
  AND EXISTS (SELECT 1 FROM consultation_requests WHERE client_id = OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'client_member_is_fixed');
END;

-- Satu baris per bagian formulir, supaya bagian keuangan dan akad bisa ditutup tanpa ikut dibaca.
-- Isinya JSON menurut versi formulirnya: mengubah pertanyaan tidak membutuhkan migration.
CREATE TABLE consultation_request_answers (
  request_id TEXT NOT NULL REFERENCES consultation_requests (id),
  section_key TEXT NOT NULL CHECK (section_key IN ('applicant', 'business', 'operations', 'finance',
    'sharia', 'goals', 'preferences', 'referral', 'consent')),
  answers_json TEXT NOT NULL CHECK (length(answers_json) <= 40000
    AND CASE WHEN json_valid(answers_json) THEN json_type(answers_json) = 'object' ELSE 0 END),
  PRIMARY KEY (request_id, section_key)
) WITHOUT ROWID;

-- Matriks 2B: hanya member, dan hanya miliknya. Izin Tim Pusat menunggu Q-63.
INSERT INTO role_permissions (role_id, permission_key, scope) VALUES
  ('role-member', 'portal.requests', 'own');
