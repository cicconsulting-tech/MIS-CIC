import { z } from "zod";
import { activeDelegationSchema } from "./delegations";
import { listQuerySchema, pageSchema } from "./list";
import { provinceCodeSchema } from "./regions";
import { visibleText } from "./text";

/** Pendampingan (`engagement`) ditolak server dengan 422 sampai P6-04. */
export const projectTypeSchema = z.enum(["assessment", "engagement"]);
export type ProjectType = z.infer<typeof projectTypeSchema>;

export const projectStatusSchema = z.enum([
  "preparation",
  "running",
  "on_hold",
  "completed",
  "cancelled",
]);
export type ProjectStatus = z.infer<typeof projectStatusSchema>;

/** Peran di dalam proyek, terpisah dari peran sistem. Peran lain menunggu Q-54. */
export const projectRoleSchema = z.enum(["lead", "consultant", "qa"]);
export type ProjectRole = z.infer<typeof projectRoleSchema>;
const addableRole = projectRoleSchema.exclude(["lead"]);

/** Keterangan asal, dihitung dari peran sistem (Q-29). Bukan hak akses. */
export const projectMemberOriginSchema = z.enum(["central", "regional"]);

const id = z.string().min(1).max(64);
const version = z.number().int().min(1);
const day = z.iso.date("Tulis tanggal dengan format YYYY-MM-DD.").nullable();
const name = visibleText(2, 160, "Isi nama proyek.");
const reason = visibleText(3, 500, "Tulis alasannya.");

/** `clientId` hanya untuk cakupan `all`; cakupan lain ditolak 403. */
export const projectListQuerySchema = listQuerySchema.extend({
  type: projectTypeSchema.or(z.literal("all")).default("all"),
  status: projectStatusSchema.or(z.literal("all")).default("all"),
  clientId: id.optional(),
});
export type ProjectListQuery = z.infer<typeof projectListQuerySchema>;

/** Yang boleh dilihat setiap anggota proyek. */
const assignedFields = {
  id: z.string(),
  code: z.string(),
  type: projectTypeSchema,
  status: projectStatusSchema,
  startsOn: z.string().nullable(),
  targetEndsOn: z.string().nullable(),
  leadName: z.string(),
};
/**
 * Tambahan untuk cakupan `all`. Nama proyek termasuk di sini: isinya teks bebas yang bisa menyebut
 * nama usaha klien (Q-57).
 */
const centralFields = {
  ...assignedFields,
  central: z.strictObject({
    name: z.string(),
    statusReason: z.string().nullable(),
    client: z.strictObject({
      id: z.string(),
      businessName: z.string(),
      /** Klien Tidak lanjut atau terarsip; proyeknya perlu ditutup manual (Q-51). */
      isClosed: z.boolean(),
    }),
  }),
};

export const assignedProjectListItemSchema = z.strictObject(assignedFields);
export type AssignedProjectListItem = z.infer<typeof assignedProjectListItemSchema>;
export const centralProjectListItemSchema = z.strictObject(centralFields);
export type CentralProjectListItem = z.infer<typeof centralProjectListItemSchema>;

/**
 * Satu halaman hanya berisi satu cakupan. `scope` ditetapkan server dari izin pemilik sesi, tidak
 * pernah dari permintaan; jawaban `assigned` yang membawa data Tim Pusat ditolak skemanya.
 */
export const assignedProjectPageSchema = pageSchema(assignedProjectListItemSchema)
  .extend({ scope: z.literal("assigned") })
  .strict();
export const centralProjectPageSchema = pageSchema(centralProjectListItemSchema)
  .extend({ scope: z.literal("all") })
  .strict();
export const projectPageSchema = z.discriminatedUnion("scope", [
  assignedProjectPageSchema,
  centralProjectPageSchema,
]);
export type ProjectPage = z.infer<typeof projectPageSchema>;

const memberFields = {
  name: z.string(),
  role: projectRoleSchema,
  origin: projectMemberOriginSchema,
  joinedOn: z.string(),
};
export const assignedProjectDetailSchema = z.strictObject({
  scope: z.literal("assigned"),
  ...assignedFields,
  members: z.array(z.strictObject(memberFields)),
});
export type AssignedProjectDetail = z.infer<typeof assignedProjectDetailSchema>;
export const centralProjectDetailSchema = z.strictObject({
  scope: z.literal("all"),
  ...centralFields,
  members: z.array(
    z.strictObject({
      ...memberFields,
      /** Keanggotaan, untuk mengeluarkan atau mengganti ketua. Hanya untuk pengelola. */
      memberId: z.string().optional(),
      /**
       * Hanya untuk pemegang `clients.delegate`. `null` berarti tanpa akses. Tidak ada untuk QA,
       * karena haknya berasal dari peran sistemnya.
       */
      delegation: activeDelegationSchema.nullable().optional(),
    }),
  ),
  /** Hanya untuk pemegang `projects.manage`. */
  manage: z.strictObject({ version, nextStatuses: z.array(projectStatusSchema) }).optional(),
});
export type CentralProjectDetail = z.infer<typeof centralProjectDetailSchema>;
export const projectDetailSchema = z.discriminatedUnion("scope", [
  assignedProjectDetailSchema,
  centralProjectDetailSchema,
]);
export type ProjectDetail = z.infer<typeof projectDetailSchema>;
export const projectDetailResponseSchema = z.object({ data: projectDetailSchema });

const inOrder = (dates: { startsOn?: string | null; targetEndsOn?: string | null }) =>
  !dates.startsOn || !dates.targetEndsOn || dates.startsOn <= dates.targetEndsOn;
const orderMessage = {
  message: "Target selesai tidak boleh sebelum tanggal mulai.",
  path: ["targetEndsOn"],
};

/** Kode, status, pembuat, dan waktu diisi server. Tidak ada `members` berperan ketua. */
export const createProjectSchema = z
  .strictObject({
    /** Dibuat sekali saat formulir dibuka. Kiriman ulang tidak membuat proyek kedua. */
    requestId: z.uuid().toLowerCase(),
    type: projectTypeSchema,
    clientId: id,
    name,
    startsOn: day.default(null),
    targetEndsOn: day.default(null),
    leadUserId: id,
    members: z
      .array(z.strictObject({ userId: id, role: addableRole }))
      .max(20, "Maksimal 20 anggota sekali simpan.")
      .default([]),
  })
  .refine(inOrder, orderMessage)
  .refine(
    ({ leadUserId, members }) =>
      new Set([leadUserId, ...members.map(({ userId }) => userId)]).size === members.length + 1,
    { message: "Satu orang hanya memegang satu peran di satu proyek.", path: ["members"] },
  );
export type CreateProject = z.infer<typeof createProjectSchema>;
export const createProjectResponseSchema = z.object({
  data: z.strictObject({
    status: z.enum(["created", "existing"]),
    id: z.string(),
    code: z.string(),
  }),
});

/** Dikirim lengkap, supaya urutan tanggal selalu bisa diperiksa. */
export const updateProjectSchema = z
  .strictObject({ version, name, startsOn: day, targetEndsOn: day })
  .refine(inOrder, orderMessage);
export type UpdateProject = z.infer<typeof updateProjectSchema>;

export const changeProjectStatusSchema = z
  .strictObject({ version, status: projectStatusSchema, reason: reason.optional() })
  .refine(({ status, reason }) => reason || (status !== "on_hold" && status !== "cancelled"), {
    message: "Tulis alasannya.",
    path: ["reason"],
  });
export type ChangeProjectStatus = z.infer<typeof changeProjectStatusSchema>;

export const addProjectMemberSchema = z.strictObject({ version, userId: id, role: addableRole });
export type AddProjectMember = z.infer<typeof addProjectMemberSchema>;
/** Ketua tidak bisa dikeluarkan; ia hanya bisa diganti. */
export const removeProjectMemberSchema = z.strictObject({ version });
/** Satu tindakan: ketua lama dan baru berganti bersama, atau tidak sama sekali. */
export const changeProjectLeadSchema = z.strictObject({
  version,
  userId: id,
  previousLead: z.enum(["consultant", "leave"]),
});
export type ChangeProjectLead = z.infer<typeof changeProjectLeadSchema>;
/** Jawaban semua perubahan di atas. */
export const projectVersionResponseSchema = z.object({ data: z.strictObject({ version }) });

const optionSearch = z.string().trim().max(100).default("");
export const projectFormOptionsQuerySchema = z.strictObject({
  type: projectTypeSchema,
  q: optionSearch,
});
const clientOption = {
  id: z.string(),
  code: z.string(),
  businessName: z.string(),
  /** Terhubung dengan akun Member. Klien yang dimasukkan Tim Pusat tidak punya akun. */
  hasMember: z.boolean(),
};
/** `notReady` masih berjalan tetapi belum Layak; ditampilkan supaya pengelola tahu sebabnya. */
export const projectFormOptionsResponseSchema = z.object({
  data: z.strictObject({
    clients: z.array(z.strictObject(clientOption)),
    notReady: z.array(
      z.strictObject({ ...clientOption, reason: z.enum(["needs_data", "not_qualified"]) }),
    ),
  }),
});
export type ProjectClientOptions = z.infer<typeof projectFormOptionsResponseSchema>["data"];
export const projectMemberOptionsQuerySchema = z
  .strictObject({
    role: projectRoleSchema,
    q: optionSearch,
    /** ID pilihan expertise. */
    expertise: z.string().max(100).default(""),
    /** Provinsi di wilayah tugas konsultan, bukan domisilinya. */
    province: provinceCodeSchema.or(z.literal("")).default(""),
  })
  .refine(({ role, expertise, province }) => role !== "qa" || (!expertise && !province), {
    message: "Expertise dan wilayah tugas hanya untuk memilih konsultan.",
    path: ["role"],
  });
export type ProjectMemberOptionsQuery = z.infer<typeof projectMemberOptionsQuerySchema>;
/** Tanpa WA, email, maupun catatan. `notReady` adalah konsultan yang belum bisa ditugaskan. */
export const projectMemberOptionsResponseSchema = z.strictObject({
  data: z.array(
    z.strictObject({ userId: z.string(), name: z.string(), origin: projectMemberOriginSchema }),
  ),
  notReady: z.array(
    z.strictObject({
      consultantId: z.string(),
      name: z.string(),
      reason: z.enum(["account_disabled", "role_missing", "unavailable"]),
    }),
  ),
});
export type ProjectMemberOptions = z.infer<typeof projectMemberOptionsResponseSchema>;
