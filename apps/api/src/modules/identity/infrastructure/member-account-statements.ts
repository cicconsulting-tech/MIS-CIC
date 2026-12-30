import type { Actor } from "../../../kernel/actor";
import { auditLog } from "../../../platform/database/audit-log";
import type { NewManualMember } from "../application/members";
import { normalizeEmail } from "../domain/email";

export const PENDING_MEMBER_CONSENT = "persetujuan-member-belum-ada";

/** Google, persetujuan, dan sesi hanya ditulis oleh alur yang memiliki bukti dari Member. */
export function newMemberAccount(
  db: D1Database,
  member: { id: string; userId: string; email: string; name: string; at: number },
  origin: { googleSub: string } | { grantedBy: string },
): D1PreparedStatement[] {
  const verified = "googleSub" in origin;
  const email = normalizeEmail(member.email);
  return [
    db
      .prepare(
        `INSERT INTO users (id, realm, email, email_normalized, google_sub, full_name,
           status, disabled_reason, last_login_at, created_at, updated_at)
         VALUES (?, 'member', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        member.userId,
        email,
        email,
        verified ? origin.googleSub : null,
        member.name,
        verified ? "active" : "disabled",
        verified ? null : PENDING_MEMBER_CONSENT,
        verified ? member.at : null,
        member.at,
        member.at,
      ),
    db
      .prepare(
        "INSERT INTO user_roles (user_id, role_id, granted_by, granted_at) VALUES (?, 'role-member', ?, ?)",
      )
      .bind(member.userId, verified ? null : origin.grantedBy, member.at),
    db
      .prepare("INSERT INTO members (id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)")
      .bind(member.id, member.userId, member.at, member.at),
  ];
}

/** Akun yang ditambahkan pengelola beserta auditnya, satu per satu maupun lewat impor. */
export const manualMemberStatements = (
  db: D1Database,
  member: NewManualMember,
  actor: Actor,
): D1PreparedStatement[] => [
  ...newMemberAccount(db, member, { grantedBy: actor.userId }),
  auditLog(db, {
    actor,
    action: "member.created",
    entityType: "member",
    entityId: member.id,
    at: member.at,
  }),
];
