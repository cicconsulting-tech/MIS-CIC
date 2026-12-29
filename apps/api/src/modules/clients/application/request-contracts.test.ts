import {
  type ConsultationForm,
  checkRequestAnswers,
  consultationForms,
  createConsultationRequestSchema,
  ownRequestsResponseSchema,
  type RequestAnswers,
  requestSectionSchema,
  visibleQuestions,
} from "@cic/contracts";
import { describe, expect, it } from "vitest";

const options = [
  { value: "yes", label: "Ya" },
  { value: "no", label: "Tidak" },
];
/** Contoh untuk test saja, bukan pertanyaan dari stakeholder. */
const form: ConsultationForm = {
  version: "contoh",
  questions: [
    { key: "nama", section: "applicant", label: "Nama", kind: "text", isRequired: true },
    { key: "jumlah", section: "business", label: "Jumlah", kind: "number", isRequired: false },
    { key: "ada", section: "finance", label: "Ada?", kind: "single", options, isRequired: true },
    {
      key: "jenis",
      section: "finance",
      label: "Jenis",
      kind: "multiple",
      options,
      isRequired: true,
      showWhen: { question: "ada", isAnyOf: ["yes"] },
    },
    {
      key: "rincian",
      section: "finance",
      label: "Rincian",
      kind: "paragraph",
      isRequired: false,
      showWhen: { question: "jenis", isAnyOf: ["no"] },
    },
    { key: "tanggal", section: "preferences", label: "Tanggal", kind: "date", isRequired: false },
    { key: "setuju", section: "consent", label: "Setuju", kind: "agreement", isRequired: true },
  ],
};
const valid: RequestAnswers = { nama: "Contoh", ada: "no", setuju: true };
const problems = (answers: RequestAnswers) => Object.keys(checkRequestAnswers(form, answers));

describe("jawaban formulir", () => {
  it("menerima jawaban lengkap, dan menyebut setiap yang wajib tetapi kosong", () => {
    expect(problems(valid)).toEqual([]);
    expect(problems({})).toEqual(["nama", "ada", "setuju"]);
    expect(problems({ ...valid, nama: "  " })).toEqual(["nama"]);
  });

  it("pertanyaan bersyarat wajib hanya saat tampil", () => {
    expect(problems({ ...valid, ada: "yes" })).toEqual(["jenis"]);
    expect(problems({ ...valid, ada: "yes", jenis: [] })).toEqual(["jenis"]);
    expect(problems({ ...valid, ada: "yes", jenis: ["yes"] })).toEqual([]);
  });

  it("menolak jawaban yang tersembunyi atau tidak dikenal, bukan mengabaikannya", () => {
    expect(problems({ ...valid, jenis: ["yes"] })).toEqual(["jenis"]);
    expect(problems({ ...valid, lain: "x" })).toEqual(["lain"]);
    // Induknya tersembunyi, jadi cucunya juga, walau jawabannya cocok.
    const hidden = { ...valid, jenis: ["no"], rincian: "x" };
    expect(problems(hidden)).toEqual(["jenis", "rincian"]);
    expect(visibleQuestions(form, hidden).map(({ key }) => key)).not.toContain("rincian");
  });

  it.each([
    ["nama", 5],
    ["jumlah", "5"],
    ["ada", "mungkin"],
    ["ada", ["no"]],
    ["tanggal", "2026-02-30"],
    ["setuju", "ya"],
  ] as const)("%s menolak %j", (key, answer) => {
    expect(problems({ ...valid, [key]: answer as never })).toEqual([key]);
  });

  it("pilihan ganda harus berupa daftar", () => {
    expect(problems({ ...valid, ada: "yes", jenis: "yes" })).toEqual(["jenis"]);
  });
});

describe("isian pengajuan", () => {
  const input = {
    requestId: "0197A000-0000-7000-8000-000000000001",
    programKey: "ibc",
    formVersion: "contoh",
    answers: valid,
  };
  const accepts = (extra: object) =>
    createConsultationRequestSchema.safeParse({ ...input, ...extra }).success;

  it("ID kiriman disamakan hurufnya", () => {
    expect(createConsultationRequestSchema.parse(input).requestId).toBe(
      input.requestId.toLowerCase(),
    );
  });

  it.each(["memberId", "clientId", "status", "createdBy", "createdAt"])(
    "menolak %s dari luar",
    (field) => expect(accepts({ [field]: "x" })).toBe(false),
  );

  it("menolak layanan, kunci, dan isi yang tidak wajar", () => {
    expect(accepts({ programKey: "engagement" })).toBe(false);
    expect(accepts({ answers: { "kunci aneh": "x" } })).toBe(false);
    expect(accepts({ answers: { nama: "x".repeat(2001) } })).toBe(false);
    for (const hidden of ["a\u202Eb", "\u3164"])
      expect(accepts({ answers: { nama: hidden } })).toBe(false);
    expect(accepts({ answers: { jenis: ["yes", "yes"] } })).toBe(false);
    expect(accepts({ answers: { setuju: false } })).toBe(false);
  });

  it("jawaban untuk member menolak data internal", () => {
    const data = { programs: [], formVersion: null, step: null, requests: [] };
    expect(ownRequestsResponseSchema.safeParse({ data }).success).toBe(true);
    for (const extra of [{ clientId: "x" }, { qualification: "qualified" }, { pic: "x" }])
      expect(ownRequestsResponseSchema.safeParse({ data: { ...data, ...extra } }).success).toBe(
        false,
      );
  });
});

/** Berlaku untuk setiap versi yang ditambahkan nanti. */
describe("daftar formulir", () => {
  it("versinya unik", () => {
    const versions = consultationForms.map(({ version }) => version);
    expect(new Set(versions).size).toBe(versions.length);
  });

  it("kuncinya unik, bagiannya berurutan, dan syaratnya menunjuk pertanyaan sebelumnya", () => {
    for (const { questions } of [form, ...consultationForms]) {
      const keys = questions.map(({ key }) => key);
      expect(new Set(keys).size).toBe(keys.length);
      const order = questions.map((item) => requestSectionSchema.options.indexOf(item.section));
      expect(order).toEqual([...order].sort((a, b) => a - b));
      questions.forEach(({ showWhen }, index) => {
        if (showWhen) expect(keys.slice(0, index)).toContain(showWhen.question);
      });
    }
  });
});
