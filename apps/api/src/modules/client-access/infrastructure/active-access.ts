import { CLIENT_IS_CLOSED } from "../../clients/public";
import { VALID_CONSULTANT } from "../../consultants/public";

/**
 * Satu-satunya syarat untuk membuka data klien lewat delegasi, dihitung ulang di setiap permintaan.
 * Alias: `d` delegasi, `p` proyek, `m` keanggotaan, `u` akun, `c` klien. Satu syarat gugur berarti
 * tanpa akses.
 */
export const ACTIVE_ACCESS = `client_delegations d
  JOIN projects p ON p.id = d.project_id AND p.client_id = d.client_id AND p.closed_at IS NULL
  JOIN project_members m ON m.project_id = p.id AND m.user_id = d.user_id AND m.left_at IS NULL
    AND m.project_role IN ('lead', 'consultant')
  JOIN users u ON u.id = d.user_id AND ${VALID_CONSULTANT}
  JOIN clients c ON c.id = d.client_id AND NOT ${CLIENT_IS_CLOSED}`;
/** Pasang di `WHERE` bersama `ACTIVE_ACCESS`. Waktunya dari pemanggil. */
export const NOT_ENDED = "d.revoked_at IS NULL AND (d.expires_at IS NULL OR d.expires_at > ?)";
