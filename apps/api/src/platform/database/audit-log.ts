import type { Actor } from "../../kernel/actor";

type AuditEntry = {
  /** Orang yang bertindak; null untuk sistem atau tamu. */
  actor: Pick<Actor, "userId"> | null;
  /** Ditulis `resource.kejadian`, misalnya `user.updated`. */
  action: string;
  entityType: string;
  entityId: string | null;
  /** Hanya nama kolom atau nilai yang tidak sensitif. Jangan isi email, nomor WA, atau omzet. */
  metadata?: Record<string, unknown>;
  at: number;
};

/** Masukkan ke UnitOfWork yang sama dengan perubahannya, supaya keduanya tersimpan bersama. */
export function auditLog(db: D1Database, entry: AuditEntry): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO audit_logs (occurred_at, actor_user_id, action, entity_type, entity_id, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      entry.at,
      entry.actor?.userId ?? null,
      entry.action,
      entry.entityType,
      entry.entityId,
      entry.metadata ? JSON.stringify(entry.metadata) : null,
    );
}

/**
 * Penanda yang berganti setiap kali salah satu `actions` tercatat. Karena audit ditulis di batch yang
 * sama dengan perubahannya, penanda ini bisa menjadi versi data. Perubahan SQL langsung tidak
 * terlihat. Dua catatan terakhir per kejadian, untuk dua perubahan yang tersimpan tidak urut waktu.
 *
 * Index: ix_audit_action.
 */
export async function auditMarker(db: D1Database, actions: readonly string[]): Promise<string> {
  const marker = await db
    .prepare(
      `SELECT group_concat(latest, '.') AS marker FROM (
         SELECT (SELECT group_concat(id, '-') FROM (
           SELECT id FROM audit_logs WHERE action = wanted.value
           ORDER BY occurred_at DESC, id DESC LIMIT 2)) AS latest
         FROM json_each(?) wanted)`,
    )
    .bind(JSON.stringify(actions))
    .first<string>("marker");
  return marker ?? "kosong";
}
