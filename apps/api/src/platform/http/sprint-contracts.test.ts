import {
  changeProjectStatusSchema,
  createProjectSchema,
  loginStartQuerySchema,
  memberConsentTexts,
  projectDetailResponseSchema,
  projectPageSchema,
  publicRegistrationResponseSchema,
  registerMemberSchema,
  setDelegationSchema,
} from "@cic/contracts";
import { describe, expect, it } from "vitest";

const registration = {
  name: "Contoh Member",
  phoneE164: "+6281200000001",
  cityCode: "3201",
  districtName: "Cibinong",
  businessName: "Usaha Contoh",
  businessSectorOptionId: "sector-1",
  businessAddress: null,
  consentVersion: "v1",
  consent: true,
  turnstileToken: "token",
};
const project = {
  requestId: "00000000-0000-4000-8000-000000000001",
  type: "assessment",
  clientId: "client-1",
  name: "Pra-assessment",
  leadUserId: "u1",
};
const item = {
  id: "p1",
  code: "CIC-PRJ-2026-0001",
  type: "assessment",
  status: "preparation",
  startsOn: null,
  targetEndsOn: null,
  leadName: "Ketua Contoh",
};
const central = {
  name: "Pra-assessment",
  statusReason: null,
  client: { id: "client-1", businessName: "Usaha Contoh", isClosed: false },
};
const member = {
  name: "Ketua Contoh",
  role: "lead",
  origin: "central",
  joinedOn: "2026-12-27",
};

describe("kontrak pendaftaran member", () => {
  it("menerima isian lengkap", () => {
    expect(registerMemberSchema.safeParse(registration).success).toBe(true);
  });

  it.each(["email", "role", "realm", "status", "id", "googleSub"])(
    "menolak %s dari luar",
    (key) => {
      expect(registerMemberSchema.safeParse({ ...registration, [key]: "x" }).success).toBe(false);
    },
  );

  it("menerima alamat yang tidak dikirim, dikosongkan, atau diisi dengan benar", () => {
    const { businessAddress: _, ...withoutAddress } = registration;
    expect(registerMemberSchema.parse(withoutAddress).businessAddress).toBeNull();
    expect(registerMemberSchema.parse(registration).businessAddress).toBeNull();
    const filled = { ...registration, businessAddress: "  Jalan Contoh 1  " };
    expect(registerMemberSchema.parse(filled).businessAddress).toBe("Jalan Contoh 1");
  });

  it.each([
    ["kosong", ""],
    ["spasi saja", "   "],
    ["karakter tersembunyi", "Jalan\u202EContoh"],
    ["terlalu panjang", "a".repeat(501)],
    ["bukan teks", 12],
  ])("menolak alamat yang %s", (_, businessAddress) => {
    expect(registerMemberSchema.safeParse({ ...registration, businessAddress }).success).toBe(
      false,
    );
  });

  it("menolak tanpa persetujuan dan nama yang tidak terlihat", () => {
    expect(registerMemberSchema.safeParse({ ...registration, consent: false }).success).toBe(false);
    expect(registerMemberSchema.safeParse({ ...registration, name: "\u3164\u3164" }).success).toBe(
      false,
    );
  });

  it("tidak mengirim formulir saat tertutup, dan belum punya teks persetujuan", () => {
    const closed = { data: { isOpen: false, form: {} } };
    expect(publicRegistrationResponseSchema.safeParse(closed).success).toBe(false);
    expect(memberConsentTexts).toEqual([]);
  });
});

describe("kontrak pintu masuk", () => {
  it("bawaannya internal, dan menolak pintu yang tidak dikenal", () => {
    expect(loginStartQuerySchema.parse({})).toEqual({ door: "internal" });
    expect(loginStartQuerySchema.safeParse({ door: "admin" }).success).toBe(false);
  });
});

describe("kontrak proyek", () => {
  const page = (scope: string, row: object) =>
    projectPageSchema.safeParse({
      scope,
      data: [row],
      meta: { page: 1, pageSize: 25, total: 1 },
    }).success;
  const detail = (scope: string, extra: object = {}) =>
    projectDetailResponseSchema.safeParse({
      data: { scope, ...item, members: [member], ...extra },
    }).success;

  it("menerima jawaban yang sah untuk kedua cakupan", () => {
    expect(page("assigned", item)).toBe(true);
    expect(page("all", { ...item, central })).toBe(true);
    expect(detail("assigned")).toBe(true);
    expect(detail("all", { central })).toBe(true);
    const manage = { version: 1, nextStatuses: ["running"] };
    expect(detail("all", { central, manage, members: [{ ...member, memberId: "m1" }] })).toBe(true);
  });

  it.each([
    ["kelompok Tim Pusat", { central }],
    ["kelompok Tim Pusat yang kosong", { central: null }],
    ["nama proyek", { name: "x" }],
    ["klien", { client: central.client }],
    ["ID klien", { clientId: "client-1" }],
    ["nama usaha", { businessName: "x" }],
    ["alasan status", { statusReason: "x" }],
  ])("cakupan assigned menolak %s di daftar dan rincian", (_, extra) => {
    expect(page("assigned", { ...item, ...extra })).toBe(false);
    expect(detail("assigned", extra)).toBe(false);
  });

  it("cakupan assigned menolak tindakan pengelola dan ID keanggotaan", () => {
    expect(detail("assigned", { manage: { version: 1, nextStatuses: [] } })).toBe(false);
    expect(detail("assigned", { members: [{ ...member, memberId: "m1" }] })).toBe(false);
  });

  it("menolak cakupan all tanpa data Tim Pusat, serta cakupan kosong atau tidak dikenal", () => {
    expect(page("all", item)).toBe(false);
    expect(detail("all")).toBe(false);
    expect(page("own", item)).toBe(false);
    expect(detail("own")).toBe(false);
    const meta = { page: 1, pageSize: 25, total: 1 };
    expect(projectPageSchema.safeParse({ data: [item], meta }).success).toBe(false);
  });

  it("satu peran per orang, dan ketua kedua ditolak", () => {
    const withMember = (userId: string, role: string) =>
      createProjectSchema.safeParse({ ...project, members: [{ userId, role }] }).success;
    expect(withMember("u2", "consultant")).toBe(true);
    expect(withMember("u1", "consultant")).toBe(false);
    expect(withMember("u2", "lead")).toBe(false);
  });

  it("menolak target sebelum mulai, serta kode dan status dari luar", () => {
    const create = (extra: object) =>
      createProjectSchema.safeParse({ ...project, ...extra }).success;
    expect(create({ startsOn: "2026-12-28", targetEndsOn: "2026-12-28" })).toBe(true);
    expect(create({ startsOn: "2026-12-28", targetEndsOn: "2026-12-27" })).toBe(false);
    expect(create({ code: "CIC-PRJ-2026-0001" })).toBe(false);
    expect(create({ status: "running" })).toBe(false);
  });

  it.each([
    ["on_hold", false],
    ["cancelled", false],
    ["running", true],
    ["completed", true],
  ])("perpindahan ke %s tanpa alasan diterima: %s", (status, accepted) => {
    expect(changeProjectStatusSchema.safeParse({ version: 1, status }).success).toBe(accepted);
    expect(
      changeProjectStatusSchema.safeParse({ version: 1, status, reason: "Alasan contoh" }).success,
    ).toBe(true);
  });
});

describe("kontrak delegasi data klien", () => {
  const body = { version: 1, groups: ["identity", "business"], reason: "Menyiapkan IBC" };
  const accepts = (changes: object) =>
    setDelegationSchema.safeParse({ ...body, ...changes }).success;

  it("menerima kelompok yang sah, dan kosong untuk mencabut", () => {
    expect(accepts({})).toBe(true);
    expect(accepts({ groups: [] })).toBe(true);
    expect(
      accepts({ groups: ["identity", "business", "staffing", "operations", "performance"] }),
    ).toBe(true);
  });

  it.each(["financial", "summary", "system", "notes", "origin", "all", "*"])(
    "menolak kelompok %s",
    (group) => {
      expect(accepts({ groups: [group] })).toBe(false);
      expect(accepts({ groups: ["business", group] })).toBe(false);
    },
  );

  it("menolak pilihan berulang, tanpa alasan, dan alasan yang tidak terlihat", () => {
    expect(accepts({ groups: ["business", "business"] })).toBe(false);
    for (const reason of ["", "  ", undefined, "\u3164\u3164\u3164"])
      expect(accepts({ reason })).toBe(false);
    // Mencabut juga wajib beralasan.
    expect(accepts({ groups: [], reason: "" })).toBe(false);
  });

  it.each(["clientId", "userId", "projectId", "grantedBy", "expiresAt"])(
    "menolak %s dari luar",
    (key) => {
      expect(accepts({ [key]: "x" })).toBe(false);
    },
  );

  const delegation = { groups: ["business"], reason: "Contoh", grantedOn: "2026-12-27" };
  const shown = (scope: "all" | "assigned", value: unknown) =>
    projectDetailResponseSchema.safeParse({
      data: {
        scope,
        ...item,
        ...(scope === "all" && { central }),
        members: [{ ...member, ...(value !== undefined && { delegation: value }) }],
      },
    }).success;

  it("rincian Tim Pusat boleh memuatnya, kosong, atau tidak menyebutnya", () => {
    for (const value of [delegation, null, undefined]) expect(shown("all", value)).toBe(true);
    expect(shown("all", { ...delegation, groups: [] })).toBe(false);
    expect(shown("all", { ...delegation, groups: ["financial"] })).toBe(false);
    expect(shown("all", { ...delegation, clientName: "x" })).toBe(false);
  });

  it("cakupan assigned dan daftar proyek menolaknya, juga bila kosong", () => {
    for (const value of [delegation, null]) expect(shown("assigned", value)).toBe(false);
    const rows = { scope: "all", meta: { page: 1, pageSize: 25, total: 1 } };
    const listed = (extra: object) =>
      projectPageSchema.safeParse({ ...rows, data: [{ ...item, central, ...extra }] }).success;
    expect(listed({})).toBe(true);
    expect(listed({ delegation })).toBe(false);
  });
});
