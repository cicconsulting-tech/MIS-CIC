import { z } from "zod";

/** Jenis akun. Selalu dibaca dari akun pemilik sesi, tidak pernah dari peran atau isian. */
export const realmSchema = z.enum(["internal", "member"]);
export type Realm = z.infer<typeof realmSchema>;
