import { memberNameSchema, phoneE164Schema, type UpdateMemberProfile } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { BusinessRuleError } from "../../../kernel/app-error";

export type BasicMemberProfile = {
  id: string;
  name: string;
  email: string;
  phoneE164: string | null;
  provinceCode: string | null;
  cityCode: string | null;
  districtName: string | null;
  version: number;
};

export function isCompleteMemberProfile(profile: BasicMemberProfile): boolean {
  return (
    memberNameSchema.safeParse(profile.name).success &&
    phoneE164Schema.safeParse(profile.phoneE164).success &&
    Boolean(profile.provinceCode && profile.cityCode)
  );
}

/** P4-14 wajib memanggil ini di server sebelum menyimpan pengajuan layanan.
 *  Pemeriksaan kelengkapan terpisah dari pemeriksaan izin layanan.
 */
export function requireCompleteMemberProfile(profile: BasicMemberProfile): void {
  if (!isCompleteMemberProfile(profile))
    throw new BusinessRuleError("Lengkapi profil dasar sebelum mengajukan layanan.");
}

export type MemberProfileRecord = BasicMemberProfile & {
  businessName: string | null;
  businessAddress: string | null;
};

type Profile = MemberProfileRecord & { complete: boolean };
export interface MemberProfile {
  read(userId: string): Promise<Profile>;
  update(actor: Actor, input: UpdateMemberProfile): Promise<Profile>;
}
