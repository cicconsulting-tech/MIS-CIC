import { ASSIGNABLE_CONSULTANT } from "../../consultants/public";
import { ACTIVE_CENTRAL_USER } from "../../identity/public";
import type { ProjectRole } from "../domain/project";

/** Akun Tim Pusat aktif yang berperan sistem QA. `u` adalah tabel `users`. */
const ACTIVE_QA = `${ACTIVE_CENTRAL_USER}
  AND EXISTS (SELECT 1 FROM user_roles q WHERE q.user_id = u.id AND q.role_id = 'role-qa')`;

/** Yang boleh dipilih untuk peran itu sekarang. */
export const eligibleFor = (role: ProjectRole): string =>
  role === "qa" ? ACTIVE_QA : ASSIGNABLE_CONSULTANT;

/** Sama, dengan perannya dari kolom `wanted.value`. */
export const ELIGIBLE_AS_WANTED = `CASE json_extract(wanted.value, '$.role')
  WHEN 'qa' THEN (${ACTIVE_QA}) ELSE (${ASSIGNABLE_CONSULTANT}) END`;

/** Keterangan Pusat atau Daerah (Q-29). Bukan hak akses, jadi akun nonaktif pun tetap dihitung. */
export const ORIGIN = `CASE WHEN EXISTS (
    SELECT 1 FROM user_roles o JOIN roles r ON r.id = o.role_id
    WHERE o.user_id = u.id AND r.is_central = 1) THEN 'central' ELSE 'regional' END`;
