import type { UpdateMemberProfile } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { NotFoundError, StaleVersionError, ValidationError } from "../../../kernel/app-error";
import { auditLog } from "../../../platform/database/audit-log";
import { D1UnitOfWork } from "../../../platform/database/d1-unit-of-work";
import {
  isCompleteMemberProfile,
  type MemberProfile,
  type MemberProfileRecord,
} from "../application/member-profile";

export class D1MemberProfile implements MemberProfile {
  constructor(
    private readonly db: D1Database,
    private readonly now: () => number,
  ) {}

  async read(userId: string) {
    const profile = await this.db
      .prepare(
        `SELECT m.id, u.full_name AS name, u.email, u.phone_e164 AS phoneE164,
         c.province_code AS provinceCode, m.city_code AS cityCode, m.district_name AS districtName,
         m.business_name AS businessName, m.business_address AS businessAddress, u.version
       FROM members m JOIN users u ON u.id = m.user_id
       LEFT JOIN cities c ON c.code = m.city_code
       WHERE u.id = ? AND u.realm = 'member' AND u.status = 'active'`,
      )
      .bind(userId)
      .first<MemberProfileRecord>();
    if (!profile) throw new NotFoundError("Profil Member tidak ditemukan.");
    return { ...profile, complete: isCompleteMemberProfile(profile) };
  }

  async update({ userId }: Actor, input: UpdateMemberProfile) {
    const { name, phoneE164, provinceCode, cityCode, districtName, version } = input;
    const at = this.now();
    const area = () =>
      this.db
        .prepare("SELECT 1 FROM cities WHERE code = ? AND province_code = ?")
        .bind(cityCode, provinceCode)
        .first();
    if (!(await area()))
      throw new ValidationError({ cityCode: "Pilih kota atau kabupaten dalam provinsi tersebut." });
    const current = await this.read(userId);
    if (current.version !== version) throw new StaleVersionError();
    const businessName =
      input.businessName === undefined ? current.businessName : input.businessName;
    const businessAddress =
      input.businessAddress === undefined ? current.businessAddress : input.businessAddress;
    const next = { ...input, businessName, businessAddress };
    const fields = (
      ["name", "phoneE164", "cityCode", "districtName", "businessName", "businessAddress"] as const
    ).filter((field) => current[field] !== next[field]);
    try {
      const work = new D1UnitOfWork(this.db)
        .addVersioned(
          this.db
            .prepare(
              `UPDATE users SET full_name = ?, phone_e164 = ?, updated_at = ?, version = version + 1
           WHERE id = ? AND realm = 'member' AND status = 'active' AND version = ?`,
            )
            .bind(name, phoneE164, at, userId, version),
        )
        .addVersioned(
          this.db
            .prepare(
              `UPDATE members SET city_code = ?, district_name = ?, business_name = ?, business_address = ?, updated_at = ?
           WHERE user_id = ? AND EXISTS (SELECT 1 FROM cities WHERE code = ? AND province_code = ?)`,
            )
            .bind(
              cityCode,
              districtName,
              businessName,
              businessAddress,
              at,
              userId,
              cityCode,
              provinceCode,
            ),
        );
      if (fields.length > 0)
        work.add(
          auditLog(this.db, {
            actor: { userId },
            action: "member.profile-updated",
            entityType: "member",
            entityId: current.id,
            metadata: { fields },
            at,
          }),
        );
      await work.commit();
    } catch (error) {
      if (error instanceof StaleVersionError && !(await area()))
        throw new ValidationError({
          cityCode: "Pilih kota atau kabupaten dalam provinsi tersebut.",
        });
      throw error;
    }
    return this.read(userId);
  }
}
