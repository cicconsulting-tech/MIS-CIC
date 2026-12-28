-- Delegasi yang berakhir tidak pernah hidup lagi sendiri (SPRINT_MEMBER_PROJECT bagian 4B.1).
--
-- Akses dihitung ulang di setiap permintaan, tetapi itu saja tidak cukup: memulihkan klien, akun, atau
-- profil akan membuka lagi delegasi lamanya. Karena itu delegasinya dicabut saat kejadiannya, lewat
-- jalan mana pun. Penutupan proyek dan keluarnya anggota sudah diurus 0012.

CREATE TRIGGER clients_end_delegations AFTER UPDATE OF crm_stage_id, archived_at ON clients
WHEN NEW.archived_at IS NOT NULL OR NEW.crm_stage_id = 'stage-lost'
BEGIN
  UPDATE client_delegations SET revoked_at = NEW.updated_at
  WHERE client_id = NEW.id AND revoked_at IS NULL;
END;
CREATE INDEX ix_delegations_client ON client_delegations (client_id) WHERE revoked_at IS NULL;

CREATE TRIGGER users_end_delegations AFTER UPDATE OF status ON users WHEN NEW.status <> 'active'
BEGIN
  UPDATE client_delegations SET revoked_at = NEW.updated_at
  WHERE user_id = NEW.id AND revoked_at IS NULL;
END;

CREATE TRIGGER consultants_end_delegations AFTER UPDATE OF archived_at ON consultants
WHEN NEW.archived_at IS NOT NULL
BEGIN
  UPDATE client_delegations SET revoked_at = NEW.updated_at
  WHERE user_id = NEW.user_id AND revoked_at IS NULL;
END;

-- Pencabutan peran Konsultan tidak memakai trigger. Menyimpan pengguna selalu menghapus lalu menulis
-- ulang perannya, jadi hilangnya baris peran belum berarti dicabut. Delegasinya dicabut di batch yang
-- sama oleh D1UserRepository.update, sesudah peran finalnya ditulis.

-- Pelengkap pemeriksaan keanggotaan di 0012: penerimanya konsultan yang sah, bukan QA, dan kliennya
-- masih berjalan.
CREATE TRIGGER client_delegations_recipient_checked BEFORE INSERT ON client_delegations
WHEN EXISTS (SELECT 1 FROM clients WHERE id = NEW.client_id
    AND (archived_at IS NOT NULL OR crm_stage_id = 'stage-lost'))
  OR EXISTS (SELECT 1 FROM project_members WHERE project_id = NEW.project_id
    AND user_id = NEW.user_id AND left_at IS NULL AND project_role NOT IN ('lead', 'consultant'))
  OR NOT EXISTS (
    SELECT 1 FROM users u
    JOIN user_roles r ON r.user_id = u.id AND r.role_id = 'role-consultant'
    JOIN consultants k ON k.user_id = u.id AND k.archived_at IS NULL
    WHERE u.id = NEW.user_id AND u.realm = 'internal' AND u.status = 'active')
BEGIN
  SELECT RAISE(ABORT, 'delegation_recipient_not_allowed');
END;
