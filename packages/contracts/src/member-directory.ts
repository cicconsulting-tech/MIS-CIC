import { z } from "zod";
import { clientSummarySchema } from "./clients";
import { pageSchema } from "./list";
import { fullMemberSchema, limitedMemberSchema, memberSearchSchema } from "./members";

/**
 * Satu daftar Member dan klien. Seorang Member yang sudah punya data klien tampil sekali; klien yang
 * dimasukkan Tim Pusat tampil tanpa akun. Saringan klien ditolak bagi yang tidak boleh melihat klien.
 */
export const memberDirectorySearchSchema = memberSearchSchema.extend({
  kind: z.enum(["all", "member", "member_client", "client"]).default("all"),
  /** Kunci tahap klien. */
  stage: z.string().max(100).default(""),
  /** `active` menyembunyikan klien tanpa akun yang terarsip; akun Member selalu tampil. */
  archive: z.enum(["active", "archived"]).default("active"),
});
export type MemberDirectorySearch = z.infer<typeof memberDirectorySearchSchema>;

const { id, code, businessName, ownerName, sector, city, pic, stage, archivedAt } =
  clientSummarySchema.shape;
const directoryClientSchema = z.strictObject({
  id,
  code,
  businessName,
  ownerName,
  /** Tidak ada bagi yang tidak boleh melihat identitas pemilik, sama seperti namanya. */
  ownerPhoneE164: z.string().optional(),
  sector,
  city,
  province: z.string().nullable(),
  pic,
  stage,
  archivedAt,
});
const row = <Member extends z.ZodType>(member: Member) =>
  z.strictObject({
    /** Null bila belum punya akun. */
    member: member.nullable(),
    /** Null bila belum punya data klien, atau pembacanya tidak boleh melihat klien. */
    client: directoryClientSchema.nullable(),
    /** Nomor WA-nya sama dengan data lain yang belum tertaut. Hanya penanda (Q-73). */
    hasSamePhone: z.boolean(),
  });

/** Kolom Member mengikuti `memberPageSchema`: dua bentuk yang ketat. */
export const memberDirectoryPageSchema = z.discriminatedUnion("view", [
  pageSchema(row(fullMemberSchema))
    .extend({ view: z.literal("full") })
    .strict(),
  pageSchema(row(limitedMemberSchema))
    .extend({ view: z.literal("limited") })
    .strict(),
]);
export type MemberDirectoryPage = z.infer<typeof memberDirectoryPageSchema>;
export type MemberDirectoryRow = MemberDirectoryPage["data"][number];
