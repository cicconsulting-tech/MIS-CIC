/** Persetujuan pemrosesan data yang belum ditarik milik `u`. */
export const VALID_CONSENT = `SELECT 1 FROM consent_records cr WHERE cr.user_id = u.id
    AND cr.purpose = 'service_processing' AND cr.withdrawn_at IS NULL`;

/**
 * Syarat SQL untuk member aktif yang persetujuan pemrosesan datanya masih berlaku. `m` adalah tabel
 * `members`, `u` tabel `users`. Tanpa ini tidak ada data usaha baru yang boleh disimpan.
 */
export const CONSENTING_MEMBER = `u.realm = 'member' AND u.status = 'active' AND EXISTS (
  ${VALID_CONSENT})`;
