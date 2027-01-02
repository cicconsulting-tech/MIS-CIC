import { env } from "cloudflare:workers";
import {
  createdConsultantResponseSchema,
  EXPECTED_ACTOR_HEADER,
  PUBLIC_CONSULTANT_PAGE_SIZE,
  publicConsultantsResponseSchema,
} from "@cic/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import type { Actor } from "../src/kernel/actor";
import {
  createListPublicConsultants,
  type PublishedConsultant,
} from "../src/modules/consultants/application/list-public-consultants";
import { auditLog } from "../src/platform/database/audit-log";
import { addUser, clearIdentity } from "./fixtures";

const URL_PATH = "https://contoh.test/api/v1/public/landing/consultants";
const CONTACT = "+628120000001";

const unlimited = { limit: async () => ({ success: true }) };
/** Simpanan di server bertahan antar test, jadi setiap test memakai versi aplikasi sendiri. */
let appVersion = "";

const read = (bindings: Partial<Record<keyof Env, unknown>> = {}, query = "", ip = "203.0.113.1") =>
  createApp().request(`${URL_PATH}${query}`, { headers: { "CF-Connecting-IP": ip } }, {
    ...env,
    APP_VERSION: appVersion,
    PUBLIC_DIRECTORY_LIMITER: unlimited,
    PUBLIC_DIRECTORY_LIST_LIMITER: unlimited,
    ...bindings,
  } as Env);

/** Seperti yang dilakukan aplikasi: perubahan dan auditnya dalam satu batch. */
const change = (sql: string, action = "consultant.updated") =>
  env.DB.batch([
    env.DB.prepare(sql),
    auditLog(env.DB, { actor: null, action, entityType: "uji", entityId: null, at: 0 }),
  ]);

/** Mencatat kueri yang benar-benar dikirim, dan jumlah baris yang dibacanya. */
function watchDatabase() {
  const seen = { queries: [] as string[], rows: 0 };
  const statement = (sql: string, values: unknown[]): unknown => ({
    bind: (...next: unknown[]) => statement(sql, next),
    all: async () => {
      seen.queries.push(sql);
      const result = await env.DB.prepare(sql)
        .bind(...values)
        .all();
      seen.rows += result.meta.rows_read;
      return result;
    },
    first: async (column: string) => {
      seen.queries.push(sql);
      const result = await env.DB.prepare(sql)
        .bind(...values)
        .all<Record<string, unknown>>();
      seen.rows += result.meta.rows_read;
      return result.results[0]?.[column] ?? null;
    },
  });
  return { seen, DB: { prepare: (sql: string) => statement(sql, []) } as unknown as D1Database };
}

async function names(response: Response | Promise<Response>) {
  const { data } = publicConsultantsResponseSchema.parse(await (await response).json());
  return data.profiles.map(({ displayName }) => displayName);
}

type Options = { status?: "active" | "disabled"; roles?: string[]; isAvailable?: boolean };

async function addConsultant(id: string, options: Options = {}) {
  const { status = "active", roles = ["role-consultant"], isAvailable = true } = options;
  await addUser({ id, status, roles });
  const number = await env.DB.prepare("SELECT COUNT(*) + 1 AS next FROM consultants").first("next");
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET phone_e164 = ? WHERE id = ?").bind(`${CONTACT}${number}`, id),
    env.DB.prepare(
      `INSERT INTO consultants (id, code, user_id, nickname, gender, city_code,
         class_origin_option_id, cohort_option_id, joined_on, is_available,
         availability_confirmed_at,
         internal_notes, personal_meeting_url, current_activity, created_at, updated_at)
       VALUES (?, ?, ?, 'Panggilan', 'male', '3273', 'uji-kelas', 'uji-angkatan', '2026-01-01', ?, 0,
         'Catatan rahasia', 'https://rapat.contoh.test', 'Aktivitas pribadi', 0, 0)`,
    ).bind(`profil-${id}`, `CIC-K-${String(number).padStart(4, "0")}`, id, isAvailable ? 1 : 0),
    ...["uji-sdm", "uji-lama", "uji-sektor"].map((option) =>
      env.DB.prepare("INSERT INTO consultant_options VALUES (?, ?)").bind(`profil-${id}`, option),
    ),
  ]);
}

const untouchable = new Proxy({} as D1Database, {
  get(_, name) {
    throw new Error(`D1 disentuh lewat ${String(name)}`);
  },
});

beforeEach(async () => {
  appVersion = crypto.randomUUID();
  await caches.default.delete(URL_PATH);
  await env.DB.prepare("DELETE FROM consent_records").run();
  await clearIdentity();
  const option = env.DB.prepare(
    `INSERT OR REPLACE INTO master_options
       (id, set_key, code, label, is_active, created_at, updated_at) VALUES (?1, ?2, ?1, ?3, ?4, 0, 0)`,
  );
  await env.DB.batch([
    option.bind("uji-kelas", "class_origin", "Kelas uji", 1),
    option.bind("uji-angkatan", "batch", "Angkatan uji", 1),
    option.bind("uji-sdm", "expertise", "SDM uji", 1),
    option.bind("uji-lama", "expertise", "Expertise nonaktif uji", 0),
    option.bind("uji-sektor", "business_sector", "Sektor uji", 1),
  ]);
});

describe("direktori konsultan publik", () => {
  it("hanya memuat kolom yang diizinkan, tanpa login", async () => {
    await addConsultant("a");
    const response = await read();
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({
      data: {
        profiles: [
          {
            publicId: expect.stringMatching(/^[0-9a-f]{32}$/),
            displayName: "Nama a",
            city: expect.any(String),
            province: { code: "32", name: "Jawa Barat" },
            expertise: ["SDM uji"],
            industries: ["Sektor uji"],
          },
        ],
        nextPage: null,
      },
    });
    for (const secret of [CONTACT, "@contoh", "CIC-K", "profil-a", "rahasia", "rapat", "pribadi"])
      expect(text).not.toContain(secret);
  });

  it("kolom tambahan dari pembaca database tidak pernah ikut keluar", async () => {
    const list = createListPublicConsultants({
      consultants: {
        listPublished: async () => ({
          consultants: [
            {
              id: "id-internal",
              displayName: "Nama",
              city: "Kota",
              province: { code: "32", name: "Jawa Barat", rahasia: "x" },
              expertise: [],
              industries: [],
              email: "a@contoh.test",
              isAvailable: false,
            } as PublishedConsultant,
          ],
          hasMore: false,
        }),
      },
      publicIdOf: async () => "0".repeat(32),
    });
    expect(await list(1)).toEqual({
      profiles: [
        {
          publicId: "0".repeat(32),
          displayName: "Nama",
          city: "Kota",
          province: { code: "32", name: "Jawa Barat" },
          expertise: [],
          industries: [],
        },
      ],
      nextPage: null,
    });
  });

  it("semua yang tercatat tampil, tanpa persetujuan, kesediaan, atau akun aktif", async () => {
    await addConsultant("biasa");
    await addConsultant("belum-diaktifkan", { status: "disabled" });
    await addConsultant("tidak-bersedia", { isAvailable: false });
    await addConsultant("tanpa-peran", { roles: [] });
    await addConsultant("ditarik");
    await env.DB.prepare(
      `INSERT INTO consent_records (id, user_id, purpose, policy_version, granted_at, withdrawn_at)
       VALUES ('setuju', 'ditarik', 'public_profile', 'uji', 0, 1)`,
    ).run();
    expect(await names(read())).toEqual([
      "Nama belum-diaktifkan",
      "Nama biasa",
      "Nama ditarik",
      "Nama tanpa-peran",
      "Nama tidak-bersedia",
    ]);
  });

  it("setiap perubahan lewat API langsung terlihat walau jawaban sebelumnya tersimpan", async () => {
    await addUser({ id: "pengelola", roles: ["role-operations"] });
    const actor: Actor = {
      userId: "pengelola",
      name: "Pengelola uji",
      permissions: new Map([
        ["consultants.read", "all"],
        ["master-data.manage", "all"],
        ["users.manage", "all"],
        ["consultants.manage", "all"],
        ["consultants.private.read", "all"],
      ]),
    };
    const send = (path: string, body: object, method = "POST") =>
      createApp({ resolveActor: async () => actor }).request(
        `/api/v1${path}`,
        {
          method,
          headers: {
            "Content-Type": "application/json",
            "Sec-Fetch-Site": "same-origin",
            [EXPECTED_ACTOR_HEADER]: actor.userId,
          },
          body: JSON.stringify(body),
        },
        env,
      );
    expect(await names(read())).toEqual([]);
    const response = await send("/consultants", {
      name: "Konsultan Baru Uji",
      email: "baru@contoh.test",
      phoneE164: CONTACT,
      nickname: "Baru",
      gender: "female",
      cityCode: "3273",
      classOriginOptionId: "uji-kelas",
      cohortOptionId: "uji-angkatan",
      expertiseIds: ["uji-sdm"],
      serviceProvinceCodes: ["32"],
      joinedOn: "2026-01-15",
    });
    expect(response.status).toBe(201);
    const { id } = createdConsultantResponseSchema.parse(await response.json()).data;
    expect(await names(read())).toEqual(["Konsultan Baru Uji"]);

    const profile = async () =>
      publicConsultantsResponseSchema.parse(await (await read()).json()).data.profiles[0];
    const apply = async (path: string, body: object, method?: string) =>
      expect((await send(path, body, method)).status).toBeLessThan(300);

    await apply(`/consultants/${id}`, { version: 1, businessSectorIds: ["uji-sektor"] }, "PATCH");
    expect(await profile()).toMatchObject({ expertise: ["SDM uji"], industries: ["Sektor uji"] });
    await apply(`/consultants/${id}`, { version: 2, name: "Nama Diganti" }, "PATCH");
    expect(await profile()).toMatchObject({ displayName: "Nama Diganti" });
    const option = { label: "Industri baru", isActive: true, version: 1 };
    await apply("/admin/options/uji-sektor", option, "PATCH");
    expect(await profile()).toMatchObject({ industries: ["Industri baru"] });
    await apply("/admin/options/uji-sektor", { ...option, isActive: false, version: 2 }, "PATCH");
    expect(await profile()).toMatchObject({ industries: [] });

    await apply(`/consultants/${id}/archive`, { version: 3 });
    expect(await names(read())).toEqual([]);
    await apply(`/consultants/${id}/restore`, { version: 4 });
    expect(await names(read())).toEqual(["Nama Diganti"]);
  });

  it("melewati satu halaman tanpa ada yang hilang atau ganda", async () => {
    await addConsultant("a");
    const total = PUBLIC_CONSULTANT_PAGE_SIZE + 3;
    const more = (sql: string) =>
      env.DB.prepare(
        `WITH RECURSIVE n(i) AS (SELECT 2 UNION ALL SELECT i + 1 FROM n WHERE i < ${total}) ${sql}`,
      );
    await env.DB.batch([
      // Nama yang sama untuk semua: urutannya harus tetap pasti di batas halaman.
      more(`INSERT INTO users
        (id, realm, email, email_normalized, full_name, status, created_at, updated_at)
        SELECT 'u' || i, 'internal', 'u' || i || '@contoh.test', 'u' || i || '@contoh.test',
          'Nama sama', 'disabled', 0, 0 FROM n`),
      more(`INSERT INTO consultants
        (id, code, user_id, nickname, gender, city_code, class_origin_option_id, cohort_option_id,
          joined_on, availability_confirmed_at, created_at, updated_at)
        SELECT 'p' || i, 'CIC-K-' || (1000 + i), 'u' || i, 'P', 'male', '3273', 'uji-kelas',
          'uji-angkatan', '2026-01-01', 0, 0, 0 FROM n`),
    ]);
    const page = async (query: string) =>
      publicConsultantsResponseSchema.parse(await (await read({}, query)).json()).data;
    const first = await page("");
    const second = await page("?page=2");
    expect(first.profiles).toHaveLength(PUBLIC_CONSULTANT_PAGE_SIZE);
    expect(first.nextPage).toBe(2);
    expect(second.nextPage).toBeNull();
    const ids = [...first.profiles, ...second.profiles].map(({ publicId }) => publicId);
    expect(new Set(ids).size).toBe(total);
    // Kuota harian D1 dipakai bersama seluruh aplikasi: banyaknya pilihan tidak boleh menambah biaya.
    await env.DB.batch(
      Array.from({ length: 40 }, (_, i) =>
        env.DB.prepare(
          `INSERT INTO master_options (id, set_key, code, label, created_at, updated_at)
           VALUES (?1, 'expertise', ?1, ?1, 0, 0)`,
        ).bind(`uji-banyak-${i}`),
      ),
    );
    const watched = watchDatabase();
    appVersion = "biaya";
    await read({ DB: watched.DB });
    expect(watched.seen.queries).toHaveLength(2);
    expect(watched.seen.rows).toBeGreaterThan(total);
    expect(watched.seen.rows).toBeLessThan(total * 10);
    await env.DB.prepare("DELETE FROM master_options WHERE id LIKE 'uji-banyak-%'").run();
    // Tepat satu halaman penuh: tidak menjanjikan halaman kosong.
    await change("UPDATE consultants SET archived_at = 1 WHERE id IN ('p2', 'p3', 'p4')");
    expect((await page("")).nextPage).toBeNull();
  });

  it.each(["0", "-1", "1.5", "abc", "11"])(
    "menolak page=%s tanpa membaca database",
    async (page) => {
      expect((await read({ DB: untouchable }, `?page=${page}`)).status).toBe(400);
    },
  );

  it.each([
    ["production bawaan", { APP_ENV: "production", PUBLIC_DIRECTORY: "closed" }],
    ["variabelnya hilang", { PUBLIC_DIRECTORY: undefined }],
    ["salah ketik", { PUBLIC_DIRECTORY: "Open" }],
  ])("gerbang darurat tertutup (%s): kosong tanpa menyentuh database", async (_, bindings) => {
    await addConsultant("a");
    expect(await names(read())).toEqual(["Nama a"]);
    const response = await read({ ...bindings, DB: untouchable });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await names(response)).toEqual([]);
  });

  it("production menerbitkan bila gerbangnya dibuka", async () => {
    await addConsultant("a", { status: "disabled" });
    const open = { APP_ENV: "production", PUBLIC_DIRECTORY: "open" };
    expect(await names(read(open))).toEqual(["Nama a"]);
  });

  it.each([
    ["diarsipkan", "archived_at = 1", "archived_at = NULL"],
    ["disembunyikan Tim Pusat", "is_hidden_on_landing = 1", "is_hidden_on_landing = 0"],
  ])("yang %s langsung hilang, dan kembali sesudah dipulihkan", async (_, hide, restore) => {
    await addConsultant("a");
    await addConsultant("b");
    expect(await names(read())).toEqual(["Nama a", "Nama b"]);
    const set = (values: string) => change(`UPDATE consultants SET ${values} WHERE user_id = 'a'`);
    await set(hide);
    const response = await read();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await names(response)).toEqual(["Nama b"]);
    await set(restore);
    expect(await names(read())).toEqual(["Nama a", "Nama b"]);
  });

  it("tidak membaca simpanan lama dan tidak menulis yang baru", async () => {
    await addConsultant("a");
    const old = Response.json(
      { data: { profiles: [], nextPage: null } },
      { headers: { "Cache-Control": "max-age=300" } },
    );
    await caches.default.put(URL_PATH, old);
    expect(await names(read())).toEqual(["Nama a"]);
    await caches.default.delete(URL_PATH);
    expect(await names(read())).toEqual(["Nama a"]);
    expect(await caches.default.match(URL_PATH)).toBeUndefined();
  });

  it("kegagalan database dijawab 500 tanpa disimpan", async () => {
    const failed = await read({ DB: untouchable });
    expect(failed.status).toBe(500);
    expect(failed.headers.get("Cache-Control")).toBe("no-store");
  });

  it("kunjungan berulang hanya membaca satu baris, dan tidak membaca daftarnya lagi", async () => {
    await addConsultant("a");
    await change("UPDATE consultants SET updated_at = 1");
    const first = await (await read()).text();
    const watched = watchDatabase();
    const again = await read({ DB: watched.DB });
    expect(again.headers.get("Cache-Control")).toBe("no-store");
    expect(again.headers.get("Content-Type")).toContain("application/json");
    expect(await again.text()).toBe(first);
    expect(watched.seen.rows).toBeLessThanOrEqual(30);
    expect(watched.seen).toEqual({
      queries: [expect.stringContaining("FROM audit_logs")],
      rows: expect.any(Number),
    });
  });

  it("simpanan development tidak pernah sampai ke production, dan sebaliknya", async () => {
    await addConsultant("a");
    const open = { PUBLIC_DIRECTORY: "open" };
    expect(await names(read({ ...open, APP_ENV: "development" }))).toEqual(["Nama a"]);
    // Versi data dan aplikasinya sama; hanya isi database yang berbeda.
    await env.DB.prepare("UPDATE users SET full_name = 'Nama lain' WHERE id = 'a'").run();
    expect(await names(read({ ...open, APP_ENV: "production" }))).toEqual(["Nama lain"]);
  });

  it("gerbang yang ditutup mengalahkan simpanan", async () => {
    await addConsultant("a");
    expect(await names(read())).toEqual(["Nama a"]);
    expect(await names(read({ PUBLIC_DIRECTORY: "closed", DB: untouchable }))).toEqual([]);
  });

  it("menolak jaringan yang meminta lebih dari 60 kali semenit, tanpa database", async () => {
    await addConsultant("a");
    // Pembatas sungguhan dari wrangler.jsonc.
    const real = { PUBLIC_DIRECTORY_LIMITER: env.PUBLIC_DIRECTORY_LIMITER };
    const { seen, DB } = watchDatabase();
    let served = 0;
    let refused: Response | undefined;
    // Hitungannya mulai lagi di pergantian menit, jadi bisa sampai dua kali batasnya.
    while (!refused && served <= 120) {
      const before = seen.queries.length;
      const response = await read({ ...real, DB }, "", `2001:db8:1:1::${served}`);
      if (response.status === 200) served += 1;
      else {
        refused = response;
        expect(seen.queries).toHaveLength(before);
      }
    }
    expect(served).toBeGreaterThanOrEqual(60);
    expect(refused?.status).toBe(429);
    expect(refused?.headers.get("Retry-After")).toBe("60");
    expect(refused?.headers.get("Cache-Control")).toBe("no-store");
    expect(await refused?.text()).not.toContain("2001:db8");
    expect((await read(real, "", "2001:db8:1:2::1")).status).toBe(200);
  });

  it("60 permintaan serentak saat simpanannya kosong tidak membaca daftar 60 kali", async () => {
    await addConsultant("a");
    const real = { PUBLIC_DIRECTORY_LIST_LIMITER: env.PUBLIC_DIRECTORY_LIST_LIMITER };
    const { seen, DB } = watchDatabase();
    const responses = await Promise.all(Array.from({ length: 60 }, () => read({ ...real, DB })));
    const lists = seen.queries.filter((sql) => !sql.includes("audit_logs"));
    expect(lists.length).toBeGreaterThan(0);
    // Batasnya 10 per menit; dua kali lipat bila pergantian menit terjadi di tengahnya.
    expect(lists.length).toBeLessThanOrEqual(20);
    // Yang lain menunggu sebentar, lalu memakai jawaban yang sudah tersimpan.
    expect(new Set(responses.map(({ status }) => status))).toEqual(new Set([200]));
  });

  it("login dan pekerjaan lain tidak memaksa daftar dibaca ulang", async () => {
    await addConsultant("a");
    await change("UPDATE consultants SET updated_at = 1");
    await read();
    const { seen, DB } = watchDatabase();
    for (const action of ["session.denied", "session.started", "client.updated"]) {
      await change("UPDATE consultants SET updated_at = 2", action);
      expect(await names(read({ DB }))).toEqual(["Nama a"]);
    }
    expect(seen.queries.filter((sql) => !sql.includes("audit_logs"))).toEqual([]);
  });

  it("jatah halaman kosong yang habis tidak menutup halaman lain", async () => {
    await addConsultant("a");
    const real = { PUBLIC_DIRECTORY_LIST_LIMITER: env.PUBLIC_DIRECTORY_LIST_LIMITER };
    let status = 200;
    for (let tries = 0; status === 200 && tries <= 20; tries++) {
      appVersion = crypto.randomUUID();
      status = (await read(real, "?page=10")).status;
    }
    expect(status).toBe(429);
    expect((await read(real, "?page=9")).status).toBe(200);
  });

  it("menjawab 429, bukan data lama, bila batas pembacaan habis dan simpanannya kosong", async () => {
    await addConsultant("a");
    expect(await names(read())).toEqual(["Nama a"]);
    await change("UPDATE consultants SET archived_at = 1");
    const { seen, DB } = watchDatabase();
    const full = { PUBLIC_DIRECTORY_LIST_LIMITER: { limit: async () => ({ success: false }) }, DB };
    const refused = await read(full);
    expect(refused.status).toBe(429);
    expect(refused.headers.get("Retry-After")).toBe("60");
    expect(seen.queries).toHaveLength(1);
  });

  it("pembatas yang hilang atau rusak dijawab 500 tanpa membaca daftarnya", async () => {
    for (const limiter of [undefined, { limit: async () => Promise.reject(new Error("rusak")) }]) {
      const failed = await read({ PUBLIC_DIRECTORY_LIMITER: limiter, DB: untouchable });
      expect(failed.status).toBe(500);
      const { seen, DB } = watchDatabase();
      expect((await read({ PUBLIC_DIRECTORY_LIST_LIMITER: limiter, DB })).status).toBe(500);
      expect(seen.queries.filter((sql) => !sql.includes("audit_logs"))).toEqual([]);
    }
  });

  it("tetap menjawab dari database bila simpanannya rusak", async () => {
    await addConsultant("a");
    const broken = vi.spyOn(caches.default, "match").mockRejectedValue(new Error("rusak"));
    const unsaved = vi.spyOn(caches.default, "put").mockRejectedValue(new Error("rusak"));
    try {
      expect(await names(read())).toEqual(["Nama a"]);
      expect(broken).toHaveBeenCalled();
      expect(unsaved).toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  });
});
