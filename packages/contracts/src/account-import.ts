import { z } from "zod";
import {
  type ImportRequest,
  type ImportResult,
  importRequestSchema,
  importResultSchema,
} from "./import";
import { manualMemberSchema } from "./members";
import { createUserSchema } from "./users";

/** Isinya sama dengan Tambah Member. Profil dan persetujuan hanya diisi oleh Member sendiri. */
export const MEMBER_IMPORT_COLUMNS = [
  { key: "name", header: "nama_lengkap" },
  { key: "email", header: "email" },
] as const;
export type MemberImportKey = (typeof MEMBER_IMPORT_COLUMNS)[number]["key"];
export const memberImportRowSchema = manualMemberSchema;
export type MemberImportRow = z.infer<typeof memberImportRowSchema>;
export const memberImportRequestSchema = importRequestSchema(memberImportRowSchema);
export type MemberImportRequest = ImportRequest<MemberImportRow>;
export type MemberImportResult = ImportResult<MemberImportKey>;
export const memberImportResponseSchema = z.strictObject({
  data: z.array(importResultSchema(MEMBER_IMPORT_COLUMNS)),
});

export const USER_IMPORT_COLUMNS = [
  { key: "name", header: "nama_lengkap" },
  { key: "email", header: "email" },
  { key: "roles", header: "peran" },
] as const;
export type UserImportKey = (typeof USER_IMPORT_COLUMNS)[number]["key"];
/**
 * Daftar tertutup. Super Admin hanya diberikan satu per satu lewat menu Pengguna, dan Konsultan lewat
 * impor konsultan, karena butuh profil.
 */
export const importableRoleSchema = z.enum(["management", "operations", "qa", "marketing"]);
export type ImportableRole = z.infer<typeof importableRoleSchema>;
export const userImportRowSchema = z.strictObject({
  name: createUserSchema.shape.name,
  email: createUserSchema.shape.email,
  roles: z
    .array(importableRoleSchema)
    .min(1, "Isi minimal satu peran.")
    .refine((roles) => new Set(roles).size === roles.length, "Peran tidak boleh berulang."),
});
export type UserImportRow = z.infer<typeof userImportRowSchema>;
export const userImportRequestSchema = importRequestSchema(userImportRowSchema);
export type UserImportRequest = ImportRequest<UserImportRow>;
export type UserImportResult = ImportResult<UserImportKey>;
export const userImportResponseSchema = z.strictObject({
  data: z.array(importResultSchema(USER_IMPORT_COLUMNS)),
});
