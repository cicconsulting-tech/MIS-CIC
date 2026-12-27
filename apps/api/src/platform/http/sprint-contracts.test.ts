import {
  changeProjectStatusSchema,
  createProjectSchema,
  loginStartQuerySchema,
  memberConsentTexts,
  projectListItemSchema,
  publicRegistrationResponseSchema,
  registerMemberSchema,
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
  it.each(["name", "client", "clientId", "statusReason"])(
    "menolak %s di luar kelompok Tim Pusat",
    (key) => {
      expect(projectListItemSchema.safeParse(item).success).toBe(true);
      expect(projectListItemSchema.safeParse({ ...item, [key]: "x" }).success).toBe(false);
    },
  );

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
