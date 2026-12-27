/**
 * Syarat SQL untuk konsultan yang boleh dipilih untuk pekerjaan baru (BR-06): akunnya aktif, profilnya
 * tidak terarsip, dan ia bersedia. `u` adalah tabel `users`.
 */
export const ASSIGNABLE_CONSULTANT = `u.realm = 'internal' AND u.status = 'active' AND EXISTS (
  SELECT 1 FROM consultants k
  WHERE k.user_id = u.id AND k.archived_at IS NULL AND k.is_available = 1)`;
