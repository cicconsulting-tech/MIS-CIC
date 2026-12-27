import type { RegisterMember } from "@cic/contracts";
import {
  ConflictError,
  StaleVersionError,
  UnauthenticatedError,
  ValidationError,
} from "../../../kernel/app-error";
import { auditLog } from "../../../platform/database/audit-log";
import { D1UnitOfWork } from "../../../platform/database/d1-unit-of-work";
import {
  ONBOARDING_SECONDS,
  type Onboarding,
  type RegistrationPolicy,
  type RegistrationStore,
  type RegistrationSubmission,
  registrationClosed,
  registrationReplay,
} from "../application/member-registration";
import type { GoogleProfile } from "../application/ports";
import { normalizeEmail } from "../domain/email";

const sectorCondition = "set_key = 'business_sector' AND is_active = 1";

export class D1MemberRegistration implements RegistrationStore {
  constructor(private readonly db: D1Database) {}

  async policy(): Promise<RegistrationPolicy> {
    const row = await this.db
      .prepare(
        "SELECT is_open AS isOpen, consent_version AS consentVersion, version FROM member_registration WHERE id = 1",
      )
      .first<{ isOpen: number; consentVersion: string | null; version: number }>();
    return {
      isOpen: row?.isOpen === 1,
      consentVersion: row?.consentVersion ?? null,
      version: row?.version ?? 0,
    };
  }

  async issue(profile: GoogleProfile, hash: string, at: number, policy: RegistrationPolicy) {
    const email = normalizeEmail(profile.email);
    const batch = new D1UnitOfWork(this.db)
      .add(this.db.prepare("DELETE FROM member_onboarding WHERE google_sub = ?").bind(profile.sub))
      .add(
        this.db
          .prepare(
            "DELETE FROM member_onboarding WHERE token_hash IN (SELECT token_hash FROM member_onboarding WHERE expires_at <= ? ORDER BY expires_at LIMIT 100)",
          )
          .bind(at),
      )
      .add(
        this.db
          .prepare(
            "DELETE FROM member_registration_attempts WHERE (google_sub_hash, attempt_on) IN (SELECT google_sub_hash, attempt_on FROM member_registration_attempts WHERE attempt_on < date(?, 'unixepoch', '+7 hours', '-1 day') ORDER BY attempt_on LIMIT 100)",
          )
          .bind(Math.floor(at / 1000)),
      )
      .addVersioned(
        this.db
          .prepare(
            `INSERT INTO member_onboarding (token_hash, google_sub, email, issued_at, expires_at)
         SELECT ?, ?, ?, ?, ? FROM member_registration
         WHERE id = 1 AND is_open = 1 AND version = ? AND consent_version = ?
           AND NOT EXISTS (SELECT 1 FROM users WHERE google_sub = ? OR email_normalized = ?)`,
          )
          .bind(
            hash,
            profile.sub,
            email,
            at,
            at + ONBOARDING_SECONDS * 1000,
            policy.version,
            policy.consentVersion,
            profile.sub,
            email,
          ),
      );
    try {
      await batch.commit();
      return true;
    } catch (error) {
      if (error instanceof StaleVersionError) return false;
      throw error;
    }
  }

  proof(hash: string): Promise<Onboarding | null> {
    return this.db
      .prepare(
        `SELECT token_hash AS hash, google_sub AS sub, email,
         expires_at AS expiresAt, used_at AS usedAt
       FROM member_onboarding WHERE token_hash = ?`,
      )
      .bind(hash)
      .first<Onboarding>();
  }

  async countAttempt(subHash: string, day: string) {
    const result = await this.db
      .prepare(
        `INSERT INTO member_registration_attempts (google_sub_hash, attempt_on, attempts) VALUES (?, ?, 1)
       ON CONFLICT (google_sub_hash, attempt_on) DO UPDATE SET attempts = attempts + 1
       WHERE attempts < 5`,
      )
      .bind(subHash, day)
      .run();
    return result.meta.changes === 1;
  }

  async sectors() {
    const result = await this.db
      .prepare(
        `SELECT id, label FROM master_options WHERE ${sectorCondition} ORDER BY sort_order, id LIMIT 100`,
      )
      .all<{ id: string; label: string }>();
    return result.results;
  }

  async validateOptions({ businessSectorOptionId, cityCode }: RegisterMember) {
    const rows = await this.db
      .prepare(
        `SELECT EXISTS(SELECT 1 FROM cities WHERE code = ?) AS city,
         EXISTS(SELECT 1 FROM master_options WHERE id = ? AND ${sectorCondition}) AS sector`,
      )
      .bind(cityCode, businessSectorOptionId)
      .first<{ city: number; sector: number }>();
    const errors: Record<string, string> = {};
    if (!rows?.city) errors.cityCode = "Pilih kota atau kabupaten yang tersedia.";
    if (!rows?.sector) errors.businessSectorOptionId = "Pilih jenis bisnis yang masih aktif.";
    if (Object.keys(errors).length > 0) throw new ValidationError(errors);
  }

  async register(input: RegistrationSubmission): Promise<void> {
    const { proof, policy, fields, at, memberId, userId, consentId } = input;
    const batch = new D1UnitOfWork(this.db)
      .addVersioned(
        this.db
          .prepare(
            `UPDATE member_onboarding SET used_at = ?, google_sub = NULL, email = NULL
         WHERE token_hash = ? AND google_sub = ? AND used_at IS NULL AND expires_at > ?`,
          )
          .bind(at, proof.hash, proof.sub, at),
      )
      .addVersioned(
        this.db
          .prepare(
            `UPDATE member_registration SET version = version
         WHERE id = 1 AND is_open = 1 AND version = ? AND consent_version = ?`,
          )
          .bind(policy.version, fields.consentVersion),
      )
      .add(
        this.db
          .prepare(
            `INSERT INTO users (id, realm, email, email_normalized, google_sub, full_name, phone_e164,
           status, last_login_at, created_at, updated_at)
         VALUES (?, 'member', ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
          )
          .bind(
            userId,
            proof.email,
            normalizeEmail(proof.email),
            proof.sub,
            fields.name,
            fields.phoneE164,
            at,
            at,
            at,
          ),
      )
      .add(
        this.db
          .prepare(
            "INSERT INTO user_roles (user_id, role_id, granted_at) VALUES (?, 'role-member', ?)",
          )
          .bind(userId, at),
      )
      .addVersioned(
        this.db
          .prepare(
            `INSERT INTO members (id, user_id, city_code, district_name, business_name,
           business_sector_option_id, business_address, created_at, updated_at)
         SELECT ?, ?, c.code, ?, ?, o.id, ?, ?, ? FROM cities c
         JOIN master_options o ON o.id = ?
         WHERE c.code = ? AND o.set_key = 'business_sector' AND o.is_active = 1`,
          )
          .bind(
            memberId,
            userId,
            fields.districtName,
            fields.businessName,
            fields.businessAddress,
            at,
            at,
            fields.businessSectorOptionId,
            fields.cityCode,
          ),
      )
      .add(
        this.db
          .prepare(
            `INSERT INTO consent_records (id, user_id, purpose, policy_version, granted_at)
         VALUES (?, ?, 'service_processing', ?, ?)`,
          )
          .bind(consentId, userId, fields.consentVersion, at),
      )
      .add(
        this.db
          .prepare(
            `INSERT INTO sessions (id_hash, user_id, created_at, last_seen_at, expires_at, user_agent)
         VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(input.sessionHash, userId, at, at, input.sessionExpiresAt, input.userAgent),
      )
      .add(
        auditLog(this.db, {
          actor: { userId },
          action: "member.registered",
          entityType: "member",
          entityId: memberId,
          at,
        }),
      );
    try {
      await batch.commit();
    } catch (error) {
      if (error instanceof StaleVersionError) {
        const [current, latest] = await Promise.all([this.policy(), this.proof(proof.hash)]);
        if (latest?.usedAt != null) throw registrationReplay();
        if (!current.isOpen) throw registrationClosed();
        if (!latest || latest.expiresAt <= at)
          throw new UnauthenticatedError("Mulai lagi pendaftaran melalui Google.");
        if (current.version !== policy.version || current.consentVersion !== fields.consentVersion)
          throw new ConflictError("Teks persetujuan sudah berubah. Baca dan setujui kembali.");
        await this.validateOptions(fields);
      }
      for (let cause = error; cause instanceof Error; cause = cause.cause) {
        if (/UNIQUE constraint failed: users\.(?:email_normalized|google_sub)/.test(cause.message))
          throw new ConflictError(
            "Pendaftaran tidak dapat diteruskan. Coba masuk melalui pintu Member.",
          );
      }
      throw error;
    }
  }
}
