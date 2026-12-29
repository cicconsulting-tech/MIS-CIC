import { z } from "zod";
import { HIDDEN_IN_PARAGRAPH, HIDDEN_MESSAGE, looksBlank } from "./text";

/** Sembilan bagian formulir, menurut urutannya. Kuncinya sama dengan `section_key` di database. */
export const requestSectionSchema = z.enum([
  "applicant",
  "business",
  "operations",
  "finance",
  "sharia",
  "goals",
  "preferences",
  "referral",
  "consent",
]);
export type RequestSection = z.infer<typeof requestSectionSchema>;

export const requestProgramKeySchema = z.enum(["initial_consultation", "ibc", "pre_assessment"]);
export type RequestProgramKey = z.infer<typeof requestProgramKeySchema>;

export const requestStatusSchema = z.enum([
  "submitted",
  "in_review",
  "scheduled",
  "closed",
  "cancelled",
]);
export type RequestStatus = z.infer<typeof requestStatusSchema>;

export type RequestOption = { value: string; label: string };
type AnswerKind =
  | { kind: "text" | "paragraph" | "number" | "date" }
  | { kind: "single" | "multiple"; options: readonly RequestOption[] }
  /** Pernyataan yang harus dicentang. */
  | { kind: "agreement" };

/**
 * Satu pertanyaan. Pertanyaan yang pilihannya belum disepakati memakai `text`, bukan pilihan karangan.
 */
export type RequestQuestion = AnswerKind & {
  /** Unik di seluruh formulir dan tidak berubah antarversi selama artinya sama. */
  key: string;
  section: RequestSection;
  label: string;
  help?: string;
  isRequired: boolean;
  /** Tampil hanya bila pertanyaan sebelumnya dijawab dengan salah satu nilai ini. */
  showWhen?: { question: string; isAnyOf: readonly string[] };
  /** Isian awal dari profil member. Hanya untuk tampilan; jawabannya tetap dikirim. */
  prefill?:
    | "name"
    | "email"
    | "phoneE164"
    | "provinceCode"
    | "cityCode"
    | "businessName"
    | "businessAddress";
};
export type ConsultationForm = { version: string; questions: readonly RequestQuestion[] };

/**
 * Formulir menurut versinya; yang terakhir dipakai untuk pengajuan baru. Versi yang sudah dipakai
 * tidak diubah, karena pengajuan yang tersimpan hanya menyebut versinya. Kosong sampai isi 37
 * pertanyaan dari stakeholder diterima (Q-70), jadi pengajuan belum bisa dikirim.
 */
export const consultationForms: readonly ConsultationForm[] = [];

const answerText = z
  .string()
  .trim()
  .max(2000, "Maksimal 2000 huruf.")
  .refine((value) => !HIDDEN_IN_PARAGRAPH.test(value), HIDDEN_MESSAGE);
const answerSchema = z.union([
  answerText,
  z.number(),
  z.literal(true),
  z
    .array(z.string().min(1).max(100))
    .max(50)
    .refine((values) => new Set(values).size === values.length, "Ada pilihan yang berulang."),
]);
export type RequestAnswer = z.infer<typeof answerSchema>;
const answersSchema = z
  .record(z.string().regex(/^[a-z][A-Za-z0-9]{0,59}$/), answerSchema)
  .refine((answers) => Object.keys(answers).length <= 100, "Terlalu banyak jawaban.");
export type RequestAnswers = z.infer<typeof answersSchema>;

/**
 * Isian pengajuan. `strictObject`: member, klien, status, dan waktu yang dikirim dari luar ditolak,
 * karena semuanya dibaca server dari sesi. Isi jawabannya diperiksa `checkRequestAnswers`.
 */
export const createConsultationRequestSchema = z.strictObject({
  /** Dibuat sekali saat formulir dibuka. Kiriman ulang dengan ID yang sama tidak membuat yang baru. */
  requestId: z.uuid().toLowerCase(),
  programKey: requestProgramKeySchema,
  formVersion: z.string().min(1).max(50),
  answers: answersSchema,
});
export type CreateConsultationRequest = z.infer<typeof createConsultationRequestSchema>;

const isEmpty = (answer: RequestAnswer | undefined) =>
  answer === undefined ||
  (typeof answer === "string" && looksBlank(answer)) ||
  (Array.isArray(answer) && answer.length === 0);

/** Pertanyaan yang tampil menurut jawabannya. Induk yang tersembunyi ikut menyembunyikan anaknya. */
export function visibleQuestions(
  form: ConsultationForm,
  answers: RequestAnswers,
): RequestQuestion[] {
  const shown = new Set<string>();
  return form.questions.filter(({ key, showWhen }) => {
    if (showWhen) {
      const answer = shown.has(showWhen.question) ? answers[showWhen.question] : undefined;
      const given = Array.isArray(answer) ? answer : [answer];
      if (!given.some((value) => typeof value === "string" && showWhen.isAnyOf.includes(value)))
        return false;
    }
    shown.add(key);
    return true;
  });
}

function problemOf(question: RequestQuestion, answer: RequestAnswer): string | null {
  switch (question.kind) {
    case "text":
    case "paragraph":
      return typeof answer === "string" ? null : "Isi dengan teks.";
    case "number":
      return typeof answer === "number" ? null : "Isi dengan angka.";
    case "date":
      return z.iso.date().safeParse(answer).success ? null : "Pilih tanggal yang benar.";
    case "agreement":
      return answer === true ? null : "Centang pernyataan ini.";
    case "single":
    case "multiple": {
      const isList = Array.isArray(answer);
      const chosen = isList ? answer : [answer];
      const isKnown = chosen.every((value) =>
        question.options.some((option) => option.value === value),
      );
      return isKnown && isList === (question.kind === "multiple")
        ? null
        : "Pilih dari pilihan yang tersedia.";
    }
  }
}

/**
 * Masalah per pertanyaan; kosong berarti sah. Dipakai layar dan server, supaya aturannya sama.
 * Jawaban untuk pertanyaan yang tidak dikenal atau sedang tidak tampil ditolak, bukan diabaikan.
 */
export function checkRequestAnswers(
  form: ConsultationForm,
  answers: RequestAnswers,
): Record<string, string> {
  const problems: Record<string, string> = {};
  const visible = new Map(visibleQuestions(form, answers).map((item) => [item.key, item]));
  for (const key of Object.keys(answers))
    if (!visible.has(key)) problems[key] = "Pertanyaan ini tidak ada di formulir.";
  for (const [key, question] of visible) {
    const answer = answers[key];
    if (answer === undefined || isEmpty(answer)) {
      if (question.isRequired) problems[key] = "Pertanyaan ini wajib diisi.";
      continue;
    }
    const problem = problemOf(question, answer);
    if (problem) problems[key] = problem;
  }
  return problems;
}

/** Langkah yang dilihat member; sama dengan `portal_step_key` tahap CRM kliennya. */
export const portalStepSchema = z.enum([
  "request",
  "follow_up",
  "initial_consultation",
  "assessment",
  "result_presentation",
  "agreement",
  "engagement",
  "extended_engagement",
  "completed",
]);
export type PortalStep = z.infer<typeof portalStepSchema>;

/** Pengajuan milik member yang masuk. Tanpa kelayakan, catatan, PIC, atau kode klien. */
export const ownRequestsSchema = z.strictObject({
  programs: z.array(z.strictObject({ key: requestProgramKeySchema, name: z.string() })),
  /** Null bila formulirnya belum tersedia, jadi pengajuan baru belum bisa dikirim. */
  formVersion: z.string().nullable(),
  /** Null sebelum pengajuan pertama, dan bila tahapnya tidak ditampilkan kepada member. */
  step: portalStepSchema.nullable(),
  /** Terbaru lebih dulu. */
  requests: z.array(
    z.strictObject({
      id: z.string(),
      programName: z.string(),
      status: requestStatusSchema,
      createdAt: z.iso.datetime(),
    }),
  ),
});
export type OwnRequests = z.infer<typeof ownRequestsSchema>;
export const ownRequestsResponseSchema = z.object({ data: ownRequestsSchema });
export const requestSavedResponseSchema = z.object({
  data: z.strictObject({ status: z.enum(["created", "existing"]), id: z.string() }),
});
