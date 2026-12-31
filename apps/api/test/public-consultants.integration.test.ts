import { env } from "cloudflare:workers";
import {
  createdConsultantResponseSchema,
  EXPECTED_ACTOR_HEADER,
  PUBLIC_CONSULTANT_PAGE_SIZE,
  publicConsultantsResponseSchema,
} from "@cic/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import type { Actor } from "../src/kernel/actor";
import {
  createListPublicConsultants,
  type PublishedConsultant,
} from "../src/modules/consultants/application/list-public-consultants";
import { addUser, clearIdentity } from "./fixtures";

const URL_PATH = "https://contoh.test/api/v1/public/landing/consultants";
const CONTACT = "+628120000001";

const read = (bindings: Partial<Record<keyof Env, unknown>> = {}, query = "") =>
  createApp().request(`${URL_PATH}${query}`, {}, { ...env, ...bindings } as Env);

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

  it("konsultan yang dibuat lewat API langsung tampil, dan hilang sesudah diarsipkan", async () => {
    await addUser({ id: "pengelola", roles: ["role-operations"] });
    const actor: Actor = {
      userId: "pengelola",
      name: "Pengelola uji",
      permissions: new Map([
        ["consultants.read", "all"],
        ["consultants.manage", "all"],
        ["consultants.private.read", "all"],
      ]),
    };
    const send = (path: string, body: object) =>
      createApp({ resolveActor: async () => actor }).request(
        `/api/v1/consultants${path}`,
        {
          method: "POST",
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
    const response = await send("", {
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

    expect((await send(`/${id}/archive`, { version: 1 })).status).toBe(200);
    expect(await names(read())).toEqual([]);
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
    let rowsRead = 0;
    const counted = {
      prepare: (sql: string) => ({
        bind: (...values: unknown[]) => ({
          all: async () => {
            const result = await env.DB.prepare(sql)
              .bind(...values)
              .all();
            rowsRead += result.meta.rows_read;
            return result;
          },
        }),
      }),
    } as unknown as D1Database;
    await read({ DB: counted });
    expect(rowsRead).toBeGreaterThan(0);
    expect(rowsRead).toBeLessThan(total * 10);
    await env.DB.prepare("DELETE FROM master_options WHERE id LIKE 'uji-banyak-%'").run();
    // Tepat satu halaman penuh: tidak menjanjikan halaman kosong.
    await env.DB.prepare(
      "UPDATE consultants SET archived_at = 1 WHERE id IN ('p2', 'p3', 'p4')",
    ).run();
    expect((await page("")).nextPage).toBeNull();
  });

  it.each(["0", "-1", "1.5", "abc", "51"])(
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
    const set = (change: string) =>
      env.DB.prepare(`UPDATE consultants SET ${change} WHERE user_id = 'a'`).run();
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
});
