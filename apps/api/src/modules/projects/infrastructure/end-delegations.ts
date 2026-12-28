/**
 * Mencabut semua delegasi aktif orang ini bila ia tidak lagi berperan Konsultan. Dimasukkan ke batch
 * yang mengubah perannya, sesudah peran finalnya ditulis. Yang dibaca hanya peran final, bukan waktu,
 * jadi peran yang kembali pada milidetik yang sama pun tidak menghidupkan delegasi lama.
 */
export const endDelegationsWithoutRole = (db: D1Database, userId: string, at: number) =>
  db
    .prepare(
      `UPDATE client_delegations SET revoked_at = ?1
       WHERE user_id = ?2 AND revoked_at IS NULL AND NOT EXISTS (
         SELECT 1 FROM user_roles WHERE user_id = ?2 AND role_id = 'role-consultant')`,
    )
    .bind(at, userId);
