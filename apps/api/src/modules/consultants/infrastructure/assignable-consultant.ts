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

/** Profilnya masih dipakai, tetapi orangnya belum bisa ditugaskan. `k` adalah profilnya. */
export const UNASSIGNABLE_CONSULTANT = `k.archived_at IS NULL AND NOT (${ASSIGNABLE_CONSULTANT})`;
/** Satu sebab, menurut urutan membereskannya. */
export const UNASSIGNABLE_REASON = `CASE WHEN u.status <> 'active' THEN 'account_disabled'
  WHEN NOT (${VALID_CONSULTANT}) THEN 'role_missing' ELSE 'unavailable' END`;

/** Syarat tambahan untuk memilih konsultan; `parameter` berisi penanda nilainya, misalnya `?3`. */
export const hasExpertise = (parameter: string) => `EXISTS (
  SELECT 1 FROM consultants ke JOIN consultant_options co ON co.consultant_id = ke.id
  WHERE ke.user_id = u.id AND co.option_id = ${parameter})`;
/** Menurut wilayah tugasnya, bukan domisili. */
export const servesProvince = (parameter: string) => `EXISTS (
  SELECT 1 FROM consultants kw JOIN consultant_service_areas sa ON sa.consultant_id = kw.id
  WHERE kw.user_id = u.id AND sa.province_code = ${parameter})`;
