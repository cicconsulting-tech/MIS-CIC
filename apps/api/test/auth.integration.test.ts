import { env } from "cloudflare:workers";
import { EXPECTED_ACTOR_HEADER, loginOptionsSchema, meResponseSchema } from "@cic/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { authServices } from "../src/composition-root";
import { ExternalServiceError } from "../src/kernel/app-error";
import type { GoogleProfile } from "../src/modules/identity/application/ports";
import { createLoginWithGoogle } from "../src/modules/identity/application/sessions";
import { D1SessionRepository } from "../src/modules/identity/infrastructure/d1-session-repository";
import { addUser, clearIdentity } from "./fixtures";

let profile: GoogleProfile | Error;

const app = createApp({
  authServices: (bindings, request) => ({
    ...authServices(bindings, request),
    google: {
      authorizationUrl: async ({ state }) => `https://google.test/?state=${state}`,
      fetchProfile: async () => {
        if (profile instanceof Error) throw profile;
        return profile;
      },
    },
  }),
});

const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
const call = (path: string, init: RequestInit = {}) =>
  app.request(
    `http://localhost${path}`,
    { ...init, headers: { "Sec-Fetch-Site": "same-origin", ...init.headers } },
    env,
  );

async function loginAs(next: GoogleProfile | Error, door = "internal") {
  profile = next;
  const start = await call(`/auth/google/start?door=${door}`);
  const state = new URL(start.headers.get("Location") ?? "").searchParams.get("state");
  return call(`/auth/google/callback?code=kode&state=${state}`, {
    headers: { Cookie: cookiesOf(start), "User-Agent": "Mozilla/5.0 (Android 14) Chrome/123.0" },
  });
}
const me = (cookie: string) => call("/api/v1/me", { headers: { Cookie: cookie } });

beforeEach(async () => {
  await clearIdentity();
  await addUser({ id: "ana", roles: ["role-super-admin"] });
});

const ana = { sub: "g-ana", email: "Ana@contoh.test", hostedDomain: "contoh.test" };

describe("login Google", () => {
  it("membuat sesi untuk akun terdaftar, lengkap dengan izinnya", async () => {
    const response = await loginAs(ana);
    expect(response.headers.get("Location")).toBe("/app");
    const cookie = response.headers.getSetCookie().find((value) => value.includes("session"));
    expect(cookie).toMatch(/^__Host-cic_session=.+HttpOnly.+Secure.+SameSite=Lax/);

    const devices = await call("/api/v1/me/sessions", {
      headers: { Cookie: cookiesOf(response), [EXPECTED_ACTOR_HEADER]: "ana" },
    });
    expect(await devices.json()).toMatchObject({
      data: [{ current: true, browser: "Chrome", os: "Android" }],
    });
    const { data } = meResponseSchema.parse(await (await me(cookiesOf(response))).json());
    expect(data).toEqual({
      id: "ana",
      realm: "internal",
      name: "Nama ana",
      roles: ["Super Admin"],
      permissions: expect.arrayContaining(["users.manage", "master-data.manage"]),
      scopes: expect.objectContaining({ "users.manage": "all", "consultants.manage": "all" }),
      ownPermissions: [],
    });
  });

  it("tidak menyimpan token asli di database", async () => {
    const cookies = cookiesOf(await loginAs(ana));
    const row = await env.DB.prepare("SELECT id_hash FROM sessions").first<{ id_hash: string }>();
    expect(row?.id_hash).toBeTruthy();
    expect(cookies).not.toContain(row?.id_hash);
  });

  it("tetap mengenali orangnya setelah email Google-nya berganti", async () => {
    await loginAs(ana);
    const response = await loginAs({
      sub: "g-ana",
      email: "baru@contoh.test",
      hostedDomain: "contoh.test",
    });
    expect(response.headers.get("Location")).toBe("/app");
  });

  it.each([
    ["belum-terdaftar", { sub: "g-x", email: "asing@contoh.test", hostedDomain: "contoh.test" }],
    ["salah-pintu", { sub: "g-m", email: "member@contoh.test", hostedDomain: "contoh.test" }],
    ["akun-nonaktif", { sub: "g-n", email: "nonaktif@contoh.test", hostedDomain: "contoh.test" }],
    [
      "akun-google-berbeda",
      { sub: "g-lain", email: "tertaut@contoh.test", hostedDomain: "contoh.test" },
    ],
    ["gangguan", new Error("Google mati")],
  ] as const)("menolak dengan alasan %s", async (reason, next) => {
    await addUser({ id: "member", realm: "member" });
    await addUser({ id: "nonaktif", status: "disabled" });
    await addUser({ id: "tertaut", googleSub: "g-asli" });
    const response = await loginAs(next);
    expect(response.headers.get("Location")).toBe(`/app/masuk?gagal=${reason}`);
    expect(cookiesOf(response)).not.toMatch(/session=\S/);
  });

  it("menolak state yang tidak cocok atau tanpa cookie", async () => {
    profile = ana;
    const start = await call("/auth/google/start");
    const forged = await call("/auth/google/callback?code=kode&state=palsu", {
      headers: { Cookie: cookiesOf(start) },
    });
    expect(forged.headers.get("Location")).toContain("gagal=gangguan");
    const bare = await call("/auth/google/callback?code=kode&state=");
    expect(bare.headers.get("Location")).toContain("gagal=gangguan");
  });
});

describe("log login", () => {
  it.each([
    ["berhasil", "/app", { ...ana, sub: "rahasia-sub" }],
    [
      "email tidak dijamin",
      "/app/masuk?gagal=belum-terdaftar",
      { ...ana, sub: "rahasia-sub", hostedDomain: null },
    ],
    [
      "ditolak",
      "/app/masuk?gagal=belum-terdaftar",
      { ...ana, sub: "rahasia-sub", email: "rahasia-email@contoh.test" },
    ],
    [
      "gagal",
      "/app/masuk?gagal=gangguan",
      new ExternalServiceError("rahasia-pesan", {
        cause: Object.assign(new Error("rahasia-token"), { name: "rahasia-nama" }),
      }),
    ],
  ] as const)(
    "tidak memuat kode, state, cookie, atau identitas saat %s",
    async (_, target, next) => {
      const lines: string[] = [];
      for (const level of ["info", "warn", "error"] as const)
        vi.spyOn(console, level).mockImplementation((line) => void lines.push(String(line)));
      profile = next;
      const start = await call("/auth/google/start");
      const state = new URL(start.headers.get("Location") ?? "").searchParams.get("state") ?? "";
      const response = await call(`/auth/google/callback?code=rahasia-kode&state=${state}`, {
        headers: { Cookie: cookiesOf(start) },
      });
      vi.restoreAllMocks();
      expect(response.headers.get("Location")).toBe(target);
      const output = lines.join("\n");
      const session = /cic_session=([^;]+)/.exec(cookiesOf(response))?.[1];
      expect(output).toContain('"route":"/auth/google/callback"');
      expect(output).not.toMatch(/rahasia|contoh\.test|code=|state=/);
      for (const value of [
        state,
        session,
        ...cookiesOf(start)
          .split(/[=.;]/)
          .filter((v) => v.length > 20),
      ])
        if (value) expect(output).not.toContain(value);
    },
  );
});

describe("penautan akun Google pertama", () => {
  const account = (id = "ana") =>
    env.DB.prepare("SELECT google_sub, status FROM users WHERE id = ?")
      .bind(id)
      .first<{ google_sub: string | null; status: string }>();
  const countSessions = async () =>
    (await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions").first<{ n: number }>())?.n;
  const lastDenial = () =>
    env.DB.prepare(
      "SELECT entity_id, metadata_json FROM audit_logs WHERE action = 'session.denied' ORDER BY id DESC LIMIT 1",
    ).first<{ entity_id: string | null; metadata_json: string }>();
  const outside = { sub: "g-luar", email: "ana@contoh.test", hostedDomain: null };
  const targetOf = (response: Response) => response.headers.get("Location");

  it("menerima Gmail dan Workspace", async () => {
    await addUser({ id: "gmail" });
    await env.DB.exec("UPDATE users SET email_normalized = 'uji@gmail.com' WHERE id = 'gmail'");
    const gmail = { sub: "g-gmail", email: "Uji@Gmail.com", hostedDomain: null };
    expect(targetOf(await loginAs(gmail))).toBe("/app");
    expect(targetOf(await loginAs(ana))).toBe("/app");
    expect((await account("gmail"))?.google_sub).toBe("g-gmail");
    expect((await account())?.google_sub).toBe("g-ana");
  });

  it("menolak email pihak ketiga walau sudah diverifikasi, tanpa menautkan apa pun", async () => {
    expect(targetOf(await loginAs(outside))).toBe("/app/masuk?gagal=belum-terdaftar");
    expect((await account())?.google_sub).toBeNull();
    expect(await countSessions()).toBe(0);
    const denial = await lastDenial();
    expect(denial).toMatchObject({ entity_id: "ana" });
    expect(denial?.metadata_json).toBe('{"reason":"email-tidak-dijamin"}');
  });

  it.each(["uji@gmail.com.contoh.test", "uji@googlemail.com", "uji@bukan-gmail.com"])(
    "tidak menganggap %s sebagai Gmail",
    async (email) => {
      await addUser({ id: "mirip" });
      await env.DB.prepare("UPDATE users SET email_normalized = ? WHERE id = 'mirip'")
        .bind(email)
        .run();
      const response = await loginAs({ sub: "g-mirip", email, hostedDomain: null });
      expect(targetOf(response)).toBe("/app/masuk?gagal=belum-terdaftar");
      expect((await account("mirip"))?.google_sub).toBeNull();
    },
  );

  it("tidak membocorkan keadaan akun kepada email yang tidak dijamin", async () => {
    await addUser({ id: "nonaktif", status: "disabled" });
    await addUser({ id: "tertaut", googleSub: "g-asli" });
    for (const id of ["nonaktif", "tertaut", "tidak-ada"]) {
      const email = `${id}@contoh.test`;
      const response = await loginAs({ sub: "g-luar", email, hostedDomain: null });
      expect(targetOf(response)).toBe("/app/masuk?gagal=belum-terdaftar");
    }
    expect((await account("tertaut"))?.google_sub).toBe("g-asli");
  });

  it("akun yang sudah tertaut dikenali lewat ID Google, apa pun emailnya", async () => {
    await addUser({ id: "tertaut", googleSub: "g-asli" });
    const response = await loginAs({ ...outside, sub: "g-asli", email: "tertaut@contoh.test" });
    expect(targetOf(response)).toBe("/app");
    // Email yang dijamin sekalipun tidak mengganti tautannya.
    const other = { sub: "g-lain", email: "tertaut@contoh.test", hostedDomain: "contoh.test" };
    expect(targetOf(await loginAs(other))).toBe("/app/masuk?gagal=akun-google-berbeda");
    expect((await account("tertaut"))?.google_sub).toBe("g-asli");
  });

  /** Menahan pembacaan akun sampai semua login membacanya, supaya semuanya melihat belum tertaut. */
  function racing(size: number) {
    let waiting = 0;
    let open = () => {};
    const gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    return async (
      next: GoogleProfile,
      beforeStart?: () => Promise<unknown>,
      realm: "internal" | "member" = "internal",
    ) => {
      const sessions = new D1SessionRepository(env.DB);
      const read = sessions.findAccounts.bind(sessions);
      let isFirst = true;
      sessions.findAccounts = async (...args) => {
        const found = await read(...args);
        if (isFirst) {
          isFirst = false;
          waiting += 1;
          if (waiting === size) open();
          await gate;
          await beforeStart?.();
        }
        return found;
      };
      return createLoginWithGoogle({ sessions, now: () => Date.now() })(next, realm);
    };
  }

  it("dari dua login pertama yang bersamaan, hanya satu yang menautkan", async () => {
    const login = racing(2);
    const results = await Promise.all([login(ana), login({ ...ana, sub: "g-saingan" })]);
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect(results.find(({ ok }) => !ok)).toMatchObject({
      ok: false,
      reason: "akun-google-berbeda",
      mayRegister: false,
    });
    const winner = results[0]?.ok ? "g-ana" : "g-saingan";
    expect((await account())?.google_sub).toBe(winner);
    expect(await countSessions()).toBe(1);
  });

  it("orang yang sama boleh login bersamaan dari dua perangkat", async () => {
    const login = racing(2);
    const results = await Promise.all([login(ana), login(ana)]);
    expect(results.every(({ ok }) => ok)).toBe(true);
    expect(await countSessions()).toBe(2);
  });

  it("menolak akun yang dinonaktifkan sesaat sebelum sesinya dibuat", async () => {
    const result = await racing(1)(ana, () =>
      env.DB.exec("UPDATE users SET status = 'disabled' WHERE id = 'ana'"),
    );
    expect(result).toEqual({ ok: false, reason: "akun-nonaktif", mayRegister: false });
    expect(await account()).toEqual({ google_sub: null, status: "disabled" });
    expect(await countSessions()).toBe(0);
  });

  it("menolak Member yang dinonaktifkan setelah akun dibaca", async () => {
    await addUser({ id: "peserta", realm: "member", roles: ["role-member"] });
    const profile = { sub: "g-peserta", email: "peserta@contoh.test", hostedDomain: "contoh.test" };
    const result = await racing(1)(
      profile,
      () => env.DB.exec("UPDATE users SET status = 'disabled' WHERE id = 'peserta'"),
      "member",
    );
    expect(result).toEqual({ ok: false, reason: "akun-nonaktif", mayRegister: false });
    expect(await countSessions()).toBe(0);
  });
});

describe("development dan production di domain yang sama", () => {
  const DEV = "https://dev.coreisecconsulting.my.id";
  const PRODUCTION = "https://coreisecconsulting.my.id";

  it("Google diminta kembali ke alamat yang sedang dibuka", async () => {
    const seen: string[] = [];
    const site = createApp({
      authServices: (bindings, request) => ({
        ...authServices(bindings, request),
        google: {
          authorizationUrl: async (_, redirectUri) => {
            seen.push(redirectUri);
            return "https://google.test/";
          },
          fetchProfile: async () => ana,
        },
      }),
    });
    const start = await site.request(`${DEV}/auth/google/start`, {}, env);
    expect(seen).toEqual([`${DEV}/auth/google/callback`]);
    // Tanpa Domain, cookie tidak pernah terkirim ke production atau subdomain lain.
    expect(start.headers.getSetCookie().join()).toMatch(/^__Host-/);
    expect(start.headers.getSetCookie().join()).not.toMatch(/domain=/i);
  });

  it.each([
    ["penanda browser same-site", { "Sec-Fetch-Site": "same-site" }],
    ["Origin production", { Origin: PRODUCTION }],
    ["tanpa penanda apa pun", {}],
  ])("menolak penulisan dari alamat lain: %s", async (_, headers) => {
    const cookie = cookiesOf(await loginAs(ana));
    const logout = (extra: Record<string, string>) =>
      app.request(
        `${DEV}/auth/logout`,
        { method: "POST", headers: { Cookie: cookie, ...extra } },
        env,
      );
    expect((await logout(headers)).status).toBe(403);
    expect((await me(cookie)).status).toBe(200);
    expect((await logout({ Origin: DEV })).status).toBe(204);
  });
});

describe("sesi", () => {
  it("mati seketika setelah keluar", async () => {
    const cookie = cookiesOf(await loginAs(ana));
    await call("/auth/logout", { method: "POST", headers: { Cookie: cookie } });
    expect((await me(cookie)).status).toBe(401);
  });

  it("mati di semua perangkat", async () => {
    const phone = cookiesOf(await loginAs(ana));
    const laptop = cookiesOf(await loginAs(ana));
    const { data } = meResponseSchema.parse(await (await me(laptop)).json());
    await call("/api/v1/me/sessions", {
      method: "DELETE",
      headers: { Cookie: laptop, [EXPECTED_ACTOR_HEADER]: data.id },
    });
    expect((await me(phone)).status).toBe(401);
  });

  it("mengikuti perubahan peran dan status pada request berikutnya", async () => {
    const cookie = cookiesOf(await loginAs(ana));
    const users = () =>
      call("/api/v1/admin/users", { headers: { Cookie: cookie, [EXPECTED_ACTOR_HEADER]: "ana" } });
    expect((await users()).status).toBe(200);
    await env.DB.exec("DELETE FROM user_roles WHERE user_id = 'ana'");
    expect((await users()).status).toBe(403);
    await env.DB.exec("UPDATE users SET status = 'disabled' WHERE id = 'ana'");
    expect((await users()).status).toBe(401);
  });

  it("menolak sesi kedaluwarsa dan token asal", async () => {
    const cookie = cookiesOf(await loginAs(ana));
    await env.DB.exec("UPDATE sessions SET expires_at = 1");
    expect((await me(cookie)).status).toBe(401);
    expect((await me("__Host-cic_session=asal")).status).toBe(401);
  });
});

describe("login lokal", () => {
  const login = (host: string) =>
    app.request(
      `${host}/auth/local`,
      {
        method: "POST",
        headers: { "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" },
        body: JSON.stringify({ userId: "ana" }),
      },
      env,
    );
  const options = async (host: string) =>
    loginOptionsSchema.parse(await (await app.request(`${host}/auth/options`, {}, env)).json());

  it("tersedia di komputer sendiri", async () => {
    expect((await options("http://localhost")).data.localUsers).toHaveLength(1);
    const response = await login("http://localhost");
    expect(response.status).toBe(204);
    expect((await me(cookiesOf(response))).status).toBe(200);
  });

  it("tidak ada di alamat publik", async () => {
    expect((await options("https://cic.example.com")).data.localUsers).toEqual([]);
    expect((await login("https://cic.example.com")).status).toBe(404);
  });
});

describe("pintu Member", () => {
  const member = { sub: "g-member", email: "member@contoh.test", hostedDomain: "contoh.test" };

  it("mengirim realm Member dan menolak akses internal walau actor cocok", async () => {
    await addUser({ id: "member", realm: "member", roles: ["role-member"] });
    const response = await loginAs(member, "member");
    expect(response.headers.get("Location")).toBe("/portal");
    const cookie = cookiesOf(response);
    expect(meResponseSchema.parse(await (await me(cookie)).json()).data).toMatchObject({
      id: "member",
      realm: "member",
      permissions: ["portal.profile", "portal.requests"],
    });
    const headers = { Cookie: cookie, [EXPECTED_ACTOR_HEADER]: "member" };
    expect((await call("/api/v1/admin/users", { headers })).status).toBe(403);
    expect((await call("/api/v1/me/consultant-profile", { headers })).status).toBe(403);
    expect((await call("/api/v1/me/sessions", { headers })).status).toBe(200);
    expect((await call("/api/v1/regions/provinces", { headers })).status).toBe(200);
    expect((await call("/api/v1/me/sessions", { headers: { Cookie: cookie } })).status).toBe(409);
    expect(
      (
        await call("/api/v1/me/sessions", {
          headers: { ...headers, [EXPECTED_ACTOR_HEADER]: "ana" },
        })
      ).status,
    ).toBe(409);
    expect((await call("/auth/logout", { method: "POST", headers })).status).toBe(204);
    expect((await me(cookie)).status).toBe(401);
  });

  it("menolak akun internal lewat pintu Member dan tidak mendaftarkan akun baru", async () => {
    const wrong = await loginAs(ana, "member");
    expect(wrong.headers.get("Location")).toBe("/portal/masuk?gagal=salah-pintu");
    const denied = await loginAs(member, "member");
    expect(denied.headers.get("Location")).toBe("/portal/masuk?gagal=pendaftaran-ditutup");
    expect(
      (await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE realm = 'member'").first())?.n,
    ).toBe(0);
    expect((await env.DB.prepare("SELECT is_open FROM member_registration").first())?.is_open).toBe(
      0,
    );
  });

  it("member door responses agree for emails Google does not vouch for", async () => {
    await addUser({ id: "member", realm: "member", roles: ["role-member"] });
    for (const id of ["member", "ana", "not-registered"]) {
      const response = await loginAs(
        { sub: `g-${id}`, email: `${id}@contoh.test`, hostedDomain: null },
        "member",
      );
      expect(response.headers.get("Location")).toBe("/portal/masuk?gagal=pendaftaran-ditutup");
      expect(cookiesOf(response)).not.toMatch(/session=\S/);
    }
    const { results } = await env.DB.prepare(
      "SELECT metadata_json FROM audit_logs WHERE action = 'session.denied'",
    ).all<{ metadata_json: string }>();
    expect(results.map((row) => JSON.parse(row.metadata_json))).toEqual([
      { reason: "email-tidak-dijamin" },
      { reason: "email-tidak-dijamin" },
    ]);
  });

  it("menolak pintu asing dan pintu yang disisipkan saat callback", async () => {
    expect((await call("/auth/google/start?door=other")).status).toBe(400);
    profile = ana;
    const start = await call("/auth/google/start?door=member");
    const state = new URL(start.headers.get("Location") ?? "").searchParams.get("state");
    const callback = await call(`/auth/google/callback?code=kode&state=${state}&door=internal`, {
      headers: { Cookie: cookiesOf(start) },
    });
    expect(callback.headers.get("Location")).toBe("/portal/masuk?gagal=gangguan");
    expect(cookiesOf(callback)).not.toMatch(/session=\S/);
  });

  it("memakai batas idle Member untuk penyelesaian dan pencabutan sesi perangkat", async () => {
    await addUser({ id: "member", realm: "member", roles: ["role-member"] });
    await loginAs(member, "member");
    await env.DB.prepare("UPDATE sessions SET last_seen_at = ? WHERE user_id = ?")
      .bind(Date.now() - 13 * 60 * 60 * 1000, "member")
      .run();
    const cookie = cookiesOf(await loginAs(member, "member"));
    const headers = { Cookie: cookie, [EXPECTED_ACTOR_HEADER]: "member" };
    const response = await call("/api/v1/me/sessions", { headers });
    const body = await response.json<{ data: { current: boolean; id: string }[] }>();
    const other = body.data.find((device) => !device.current);
    expect(body.data).toHaveLength(2);
    expect(other).toBeDefined();
    const revoke = await call(`/api/v1/me/sessions/${other?.id}`, { method: "DELETE", headers });
    expect(revoke.status).toBe(204);
    const all = await call("/api/v1/me/sessions", { method: "DELETE", headers });
    expect(all.status).toBe(204);
    expect((await me(cookie)).status).toBe(401);
  });

  it("menolak role lintas realm dari katalog internal, API, dan database", async () => {
    await addUser({ id: "member", realm: "member", roles: ["role-member"] });
    const cookie = cookiesOf(await loginAs(ana));
    const headers = { Cookie: cookie, [EXPECTED_ACTOR_HEADER]: "ana" };
    const list = await call("/api/v1/admin/roles", { headers });
    const roles = await list.json<{ data: { id: string }[] }>();
    expect(roles.data.map(({ id }) => id)).not.toContain("role-member");
    const create = await call("/api/v1/admin/users", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Pengguna Contoh",
        email: "internal-baru@contoh.test",
        roleIds: ["role-member"],
      }),
    });
    expect(create.status).toBe(400);
    for (const [id, role] of [
      ["ana", "role-member"],
      ["member", "role-super-admin"],
    ]) {
      await expect(
        env.DB.prepare("INSERT INTO user_roles (user_id, role_id, granted_at) VALUES (?, ?, 0)")
          .bind(id, role)
          .run(),
      ).rejects.toThrow("user_role_realm_mismatch");
    }
  });
});

it("mengikat pintu pada PKCE agar perubahan cookie tantangan tidak bisa menukar kode", async () => {
  let issuedVerifier = "";
  const bound = createApp({
    authServices: (bindings, request) => ({
      ...authServices(bindings, request),
      google: {
        authorizationUrl: async ({ state, codeVerifier }) => {
          issuedVerifier = codeVerifier;
          return `https://google.test/?state=${state}`;
        },
        fetchProfile: async (_, { codeVerifier }) => {
          if (codeVerifier !== issuedVerifier) throw new ExternalServiceError("PKCE tidak cocok.");
          return ana;
        },
      },
    }),
  });
  const start = await bound.request("http://localhost/auth/google/start?door=member", {}, env);
  const state = new URL(start.headers.get("Location") ?? "").searchParams.get("state");
  const cookie = cookiesOf(start).replace(/\.member$/, ".internal");
  expect(cookie).not.toBe(cookiesOf(start));
  const result = await bound.request(
    `http://localhost/auth/google/callback?code=kode&state=${state}`,
    { headers: { Cookie: cookie } },
    env,
  );
  expect(result.headers.get("Location")).toBe("/app/masuk?gagal=gangguan");
  expect(cookiesOf(result)).not.toMatch(/session=\S/);
});
