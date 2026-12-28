/**
 * Syarat SQL untuk konsultan yang sah: akunnya aktif, masih berperan Konsultan, dan profilnya tidak
 * terarsip. Cukup untuk meneruskan pekerjaan yang sedang berjalan. `u` adalah tabel `users`.
 */
export const VALID_CONSULTANT = `u.realm = 'internal' AND u.status = 'active'
  AND EXISTS (SELECT 1 FROM user_roles kr
    WHERE kr.user_id = u.id AND kr.role_id = 'role-consultant')
  AND EXISTS (SELECT 1 FROM consultants k WHERE k.user_id = u.id AND k.archived_at IS NULL)`;

/** Untuk pekerjaan baru ia juga harus bersedia (BR-06). */
export const ASSIGNABLE_CONSULTANT = `${VALID_CONSULTANT}
  AND EXISTS (SELECT 1 FROM consultants ka WHERE ka.user_id = u.id AND ka.is_available = 1)`;
