import { env } from "cloudflare:workers";
import { publicConsultantsResponseSchema } from "@cic/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { addUser, clearIdentity } from "./fixtures";

const URL_PATH = "https://contoh.test/api/v1/public/landing/consultants";
const CONTACT = "+628120000001";

const read = (bindings: Partial<Record<keyof Env, unknown>> = {}, query = "") =>
  createApp().request(`${URL_PATH}${query}`, {}, { ...env, ...bindings } as Env);

async function names(response: Response | Promise<Response>) {
  const { data } = publicConsultantsResponseSchema.parse(await (await response).json());
  return data.profiles.map(({ displayName }) => displayName);
}

type Options = { status?: "active" | "disabled"; roles?: string[]; consent?: string | null };

async function addConsultant(id: string, options: Options = {}) {
  const { status = "active", roles = ["role-consultant"], consent = "public_profile" } = options;
  await addUser({ id, status, roles });
  const number = await env.DB.prepare("SELECT COUNT(*) + 1 AS next FROM consultants").first("next");
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET phone_e164 = ? WHERE id = ?").bind(`${CONTACT}${number}`, id),
    env.DB.prepare(
      `INSERT INTO consultants (id, code, user_id, nickname, gender, city_code,
         class_origin_option_id, cohort_option_id, joined_on, availability_confirmed_at,
         internal_notes, personal_meeting_url, current_activity, created_at, updated_at)
       VALUES (?, ?, ?, 'Panggilan', 'male', '3273', 'uji-kelas', 'uji-angkatan', '2026-01-01', 0,
         'Catatan rahasia', 'https://rapat.contoh.test', 'Aktivitas pribadi', 0, 0)`,
    ).bind(`profil-${id}`, `CIC-K-${String(number).padStart(4, "0")}`, id),
    ...["uji-sdm", "uji-lama", "uji-sektor"].map((option) =>
      env.DB.prepare("INSERT INTO consultant_options VALUES (?, ?)").bind(`profil-${id}`, option),
    ),
    ...(consent
      ? [
          env.DB.prepare(
            `INSERT INTO consent_records (id, user_id, purpose, policy_version, granted_at)
             VALUES (?, ?, ?, 'uji', 0)`,
          ).bind(`setuju-${id}`, id, consent),
        ]
      : []),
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
      },
    });
    for (const secret of [CONTACT, "@contoh", "CIC-K", "profil-a", "rahasia", "rapat", "pribadi"])
      expect(text).not.toContain(secret);
  });

  it("tidak menerbitkan siapa pun tanpa persetujuan publikasi yang masih berlaku", async () => {
    await addConsultant("tanpa-persetujuan", { consent: null });
    await addConsultant("tujuan-lain", { consent: "service_processing" });
    await addConsultant("ditarik");
    await env.DB.prepare(
      "UPDATE consent_records SET withdrawn_at = 1 WHERE user_id = 'ditarik'",
    ).run();
    expect(await names(read())).toEqual([]);
  });

  it("persetujuan tidak cukup bila disembunyikan, diarsipkan, nonaktif, atau bukan konsultan", async () => {
    await addConsultant("tampil");
    await addConsultant("disembunyikan");
    await addConsultant("arsip");
    await addConsultant("nonaktif", { status: "disabled" });
    await addConsultant("bukan-konsultan", { roles: ["role-qa"] });
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE consultants SET is_hidden_on_landing = 1 WHERE user_id = 'disembunyikan'",
      ),
      env.DB.prepare("UPDATE consultants SET archived_at = 1 WHERE user_id = 'arsip'"),
    ]);
    expect(await names(read())).toEqual(["Nama tampil"]);
  });

  it("kosong di production tanpa menyentuh database", async () => {
    await addConsultant("a");
    expect(await names(read())).toEqual(["Nama a"]);
    const response = await read({ APP_ENV: "production", DB: untouchable });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await names(response)).toEqual([]);
  });

  it.each([
    ["persetujuan ditarik", "UPDATE consent_records SET withdrawn_at = 1 WHERE user_id = 'a'"],
    ["profil disembunyikan", "UPDATE consultants SET is_hidden_on_landing = 1 WHERE user_id = 'a'"],
    ["akun dinonaktifkan", "UPDATE users SET status = 'disabled' WHERE id = 'a'"],
  ])("%s langsung hilang di permintaan berikutnya", async (_, change) => {
    await addConsultant("a");
    await addConsultant("b");
    expect(await names(read())).toEqual(["Nama a", "Nama b"]);
    await env.DB.prepare(change).run();
    const response = await read();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await names(response)).toEqual(["Nama b"]);
  });

  it("tidak membaca simpanan lama dan tidak menulis yang baru", async () => {
    await addConsultant("a");
    const old = Response.json(
      { data: { profiles: [] } },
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
