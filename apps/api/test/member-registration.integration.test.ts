import { env } from "cloudflare:workers";
import {
  EXPECTED_ACTOR_HEADER,
  meResponseSchema,
  publicRegistrationResponseSchema,
  REQUEST_MAX_BYTES,
} from "@cic/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { authServices } from "../src/composition-root";
import { uuidV7 } from "../src/kernel/uuid-v7";
import { createMemberRegistration } from "../src/modules/identity/application/member-registration";
import type { GoogleProfile } from "../src/modules/identity/application/ports";
import { D1MemberRegistration } from "../src/modules/identity/infrastructure/d1-member-registration";
import { D1RegionRepository } from "../src/modules/master-data/infrastructure/d1-region-repository";
import { addUser, clearIdentity } from "./fixtures";

let approved: boolean;
let clock: number;
let profile: GoogleProfile;
let challenge: () => Promise<boolean>;
const app = createApp({
  authServices: (bindings, request) => ({
    ...authServices(bindings, request),
    google: {
      authorizationUrl: async ({ state }) => `https://google.test/?state=${state}`,
      fetchProfile: async () => profile,
    },
  }),
  registrationServices: (bindings) =>
    createMemberRegistration({
      store: new D1MemberRegistration(bindings.DB),
      regions: new D1RegionRepository(bindings.DB),
      consents: [{ version: "fixture-v1", body: "Teks persetujuan sintetis." }],
      approved,
      verify: () => challenge(),
      now: () => clock,
      newId: uuidV7,
      userAgent: null,
    }),
});
const registration = "/api/v1/public/registration";
const contexts = new Map<string, string>();
const signup = "/api/v1/public/members";
const input = {
  name: "Member Contoh",
  phoneE164: "+6281200000001",
  cityCode: "3201",
  districtName: "Kecamatan Contoh",
  businessName: "Usaha Contoh",
  businessSectorOptionId: "sector-reg",
  consentVersion: "fixture-v1",
  consent: true,
  turnstileToken: "fixture",
};
function call(path: string, init: RequestInit = {}) {
  return app.request(
    `http://localhost${path}`,
    {
      ...init,
      headers: { "Sec-Fetch-Site": "same-origin", ...init.headers },
    },
    env,
  );
}
function fromCookie(response: Response, prefix: string) {
  return (
    response.headers
      .getSetCookie()
      .find((v) => v.startsWith(prefix))
      ?.split(";")[0] ?? ""
  );
}
async function oauth() {
  const start = await call("/auth/google/start?door=member");
  const state = new URL(start.headers.get("Location") ?? "").searchParams.get("state");
  return call(`/auth/google/callback?code=test&state=${state}`, {
    headers: { Cookie: fromCookie(start, "__Host-cic_oauth=") },
  });
}
async function proof() {
  const response = await oauth();
  expect(response.headers.get("Location")).toBe("/portal/daftar");
  const cookie = fromCookie(response, "__Host-cic_member_onboarding=");
  expect(cookie).toBeTruthy();
  const page = await call(registration, { headers: { Cookie: cookie } });
  const context = page.headers.get("X-Registration-Context");
  expect(context).toBeTruthy();
  contexts.set(cookie, context ?? "");
  return cookie;
}
const send = (cookie: string, body: unknown = input, context = contexts.get(cookie) ?? "") =>
  call(signup, {
    method: "POST",
    headers: {
      Cookie: cookie,
      "Content-Type": "application/json",
      "X-Registration-Context": context,
    },
    body: JSON.stringify(body),
  });
const enable = async () => {
  approved = true;
  await env.DB.exec(
    "UPDATE member_registration SET is_open = 1, consent_version = 'fixture-v1' WHERE id = 1",
  );
};
const counts = () =>
  env.DB.prepare(`SELECT
  (SELECT count(*) FROM members) AS members,
  (SELECT count(*) FROM users WHERE realm='member') AS accounts,
  (SELECT count(*) FROM consent_records) AS consents,
  (SELECT count(*) FROM sessions) AS sessions,
  (SELECT count(*) FROM user_roles WHERE role_id='role-member') AS roles,
  (SELECT count(*) FROM audit_logs WHERE action='member.registered') AS audits`).first();
const empty = { members: 0, accounts: 0, consents: 0, sessions: 0, roles: 0, audits: 0 };

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM members"),
    env.DB.prepare("DELETE FROM consent_records"),
    env.DB.prepare("DELETE FROM member_onboarding"),
    env.DB.prepare("DELETE FROM member_registration_attempts"),
    env.DB.prepare(
      "UPDATE member_registration SET is_open=0, consent_version=NULL, version=1 WHERE id=1",
    ),
    env.DB.prepare(
      "INSERT OR IGNORE INTO master_options (id, set_key, code, label, sort_order, is_active, created_at, updated_at) VALUES ('sector-reg','business_sector','reg-test','Sektor Contoh',1,1,0,0)",
    ),
  ]);
  await clearIdentity();
  contexts.clear();
  approved = false;
  clock = Date.now();
  profile = { sub: "google-fixture", email: "pendaftar@contoh.test", hostedDomain: "contoh.test" };
  challenge = async () => true;
});

describe("pendaftaran publik Member", () => {
  it("tertutup tanpa persetujuan peluncuran, walau flag D1 terbuka", async () => {
    await enable();
    approved = false;
    const response = await call(registration);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ data: { isOpen: false } });
    expect((await call(registration, { method: "HEAD" })).status).toBe(404);
    expect((await send("", null)).status).toBe(403);
    expect((await oauth()).headers.get("Location")).toBe("/portal/masuk?gagal=pendaftaran-ditutup");
    expect(await counts()).toEqual(empty);
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM member_onboarding").first())?.n).toBe(
      0,
    );
  });

  it("form lengkap hanya dengan bukti, tidak membuka API privat atau wilayah", async () => {
    await enable();
    expect(await (await call(registration)).json()).toEqual({ data: { isOpen: true } });
    const cookie = await proof();
    const res = await call(`${registration}?province=32`, { headers: { Cookie: cookie } });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(publicRegistrationResponseSchema.parse(await res.json()).data).toMatchObject({
      isOpen: true,
      form: {
        email: profile.email,
        cities: expect.arrayContaining([expect.objectContaining({ code: "3201" })]),
      },
    });
    for (const path of ["/api/v1/me", "/api/v1/regions/provinces", "/api/v1/admin/users"])
      expect((await call(path, { headers: { Cookie: cookie } })).status).toBe(401);
    expect(
      (
        await call(signup, {
          method: "POST",
          headers: { Cookie: cookie, "Sec-Fetch-Site": "cross-site" },
        })
      ).status,
    ).toBe(403);
  });

  it("menulis satu akun Member, profil, consent dan sesi untuk dua kiriman serentak", async () => {
    await enable();
    const cookie = await proof();
    const responses = await Promise.all([send(cookie), send(cookie)]);
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await counts()).toEqual({
      members: 1,
      accounts: 1,
      consents: 1,
      sessions: 1,
      roles: 1,
      audits: 1,
    });
    const success = responses.find(({ status }) => status === 201);
    if (!success) throw new Error("Sesi baru tidak ditemukan.");
    const session = fromCookie(success, "__Host-cic_session=");
    expect(session).toBeTruthy();
    const me = meResponseSchema.parse(
      await (await call("/api/v1/me", { headers: { Cookie: session } })).json(),
    );
    expect(me.data).toMatchObject({ realm: "member", permissions: ["portal.profile"] });
    expect(
      (
        await call("/api/v1/admin/users", {
          headers: { Cookie: session, [EXPECTED_ACTOR_HEADER]: me.data.id },
        })
      ).status,
    ).toBe(403);
    expect(await env.DB.prepare("SELECT google_sub, full_name FROM users").first()).toEqual({
      google_sub: profile.sub,
      full_name: input.name,
    });
    expect(await env.DB.prepare("SELECT google_sub,email FROM member_onboarding").first()).toEqual({
      google_sub: null,
      email: null,
    });
    expect((await oauth()).headers.get("Location")).toBe("/portal");
  });

  it("menghitung isian tidak sah dan tidak memulai ulang kuota saat bukti diganti", async () => {
    await enable();
    clock = Date.parse("2026-12-27T16:55:00Z");
    const first = await proof();
    for (let i = 0; i < 5; i++)
      expect((await send(first, { ...input, role: "admin" })).status).toBe(400);
    const replacement = await proof();
    expect((await send(first)).status).toBe(401);
    expect((await send(replacement)).status).toBe(429);
    clock += 6 * 60_000;
    expect((await send(replacement, { ...input, email: "other@contoh.test" })).status).toBe(400);
    expect(await counts()).toEqual(empty);
  });

  it("hanya menerima satu dari dua pengiriman serentak pada batas percobaan", async () => {
    await enable();
    const cookie = await proof();
    const invalid = { ...input, realm: "internal" };
    for (let i = 0; i < 4; i++) expect((await send(cookie, invalid)).status).toBe(400);
    const results = await Promise.all([send(cookie, invalid), send(cookie, invalid)]);
    expect(results.map(({ status }) => status).sort()).toEqual([400, 429]);
    expect(
      await env.DB.prepare("SELECT attempts FROM member_registration_attempts").first(),
    ).toEqual({ attempts: 5 });
    expect(await counts()).toEqual(empty);
  });

  it("menolak Turnstile gagal dan galat, tetap menghitung tanpa memakai bukti", async () => {
    await enable();
    const cookie = await proof();
    challenge = async () => false;
    expect((await send(cookie)).status).toBe(403);
    challenge = async () => {
      throw new Error("fixture");
    };
    expect((await send(cookie)).status).toBe(502);
    expect(await counts()).toEqual(empty);
    expect(
      await env.DB.prepare("SELECT attempts FROM member_registration_attempts").first(),
    ).toEqual({ attempts: 2 });
    expect(await env.DB.prepare("SELECT used_at FROM member_onboarding").first()).toEqual({
      used_at: null,
    });
  });

  it("membatasi JSON dengan bukti yang sah dan tetap menghitung percobaan", async () => {
    await enable();
    const cookie = await proof();
    const response = await call(signup, {
      method: "POST",
      headers: {
        Cookie: cookie,
        "Content-Type": "application/json",
        "X-Registration-Context": contexts.get(cookie) ?? "",
      },
      body: " ".repeat(REQUEST_MAX_BYTES + 1),
    });
    expect(response.status).toBe(413);
    expect(
      await env.DB.prepare("SELECT attempts FROM member_registration_attempts").first(),
    ).toEqual({ attempts: 1 });
    expect(await counts()).toEqual(empty);
  });

  it("formulir lama tidak ikut memakai bukti Google yang lebih baru di tab lain", async () => {
    await enable();
    const first = await proof();
    profile = { ...profile, sub: "google-second", email: "second@contoh.test" };
    const second = await proof();
    const stale = contexts.get(first) ?? "";
    const cities = await call(`${registration}?province=32`, {
      headers: { Cookie: second, "X-Registration-Context": stale },
    });
    expect(cities.status).toBe(409);
    expect((await send(second, input, stale)).status).toBe(409);
    expect((await send(second, input, "")).status).toBe(409);
    expect(
      await env.DB.prepare("SELECT attempts FROM member_registration_attempts").first(),
    ).toBeNull();
    expect(await counts()).toEqual(empty);
  });

  it("menolak bukti kedaluwarsa sebelum menghitung percobaan", async () => {
    await enable();
    const cookie = await proof();
    clock += 10 * 60_000;
    expect((await send(cookie)).status).toBe(401);
    expect(
      await env.DB.prepare("SELECT attempts FROM member_registration_attempts").first(),
    ).toBeNull();
    expect(await counts()).toEqual(empty);
  });

  it("membatalkan batch saat pendaftaran ditutup setelah Turnstile", async () => {
    await enable();
    const cookie = await proof();
    challenge = async () => {
      await env.DB.exec(
        "UPDATE member_registration SET is_open = 0, version = version + 1 WHERE id = 1",
      );
      return true;
    };
    expect((await send(cookie)).status).toBe(403);
    expect(await counts()).toEqual(empty);
    expect(await env.DB.prepare("SELECT used_at FROM member_onboarding").first()).toEqual({
      used_at: null,
    });
  });

  it("mengembalikan 409 saat versi persetujuan berganti dan tidak memakai bukti", async () => {
    await enable();
    const cookie = await proof();
    challenge = async () => {
      await env.DB.exec(
        "UPDATE member_registration SET consent_version = 'other', version = version + 1 WHERE id = 1",
      );
      return true;
    };
    expect((await send(cookie)).status).toBe(409);
    expect(await counts()).toEqual(empty);
    expect(await env.DB.prepare("SELECT used_at FROM member_onboarding").first()).toEqual({
      used_at: null,
    });
  });

  it("menyamakan jawaban email yang tidak dijamin di dua realm dan tanpa akun", async () => {
    await enable();
    await addUser({ id: "known-member", realm: "member" });
    await addUser({ id: "known-internal" });
    for (const id of ["known-member", "known-internal", "unknown"]) {
      profile = { sub: `fixture-${id}`, email: `${id}@contoh.test`, hostedDomain: null };
      const res = await oauth();
      expect(res.headers.get("Location")).toBe("/portal/masuk?gagal=email-tidak-didukung");
      expect(fromCookie(res, "__Host-cic_session=")).toBe("");
    }
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM member_onboarding").first())?.n).toBe(
      0,
    );
  });

  it("bentrok lintas realm tepat sebelum batch tidak meninggalkan profil atau sesi", async () => {
    await enable();
    const cookie = await proof();
    challenge = async () => {
      await addUser({ id: "pendaftar" });
      return true;
    };
    const response = await send(cookie);
    expect(response.status).toBe(409);
    const error = await response.json<{
      error: { code: string; message: string; fields?: unknown };
    }>();
    expect(error.error).toMatchObject({
      code: "CONFLICT",
      message: "Pendaftaran tidak dapat diteruskan. Coba masuk melalui pintu Member.",
    });
    expect(error.error.fields).toBeUndefined();
    expect(await counts()).toEqual(empty);
    expect(await env.DB.prepare("SELECT used_at FROM member_onboarding").first()).toEqual({
      used_at: null,
    });
  });
});
