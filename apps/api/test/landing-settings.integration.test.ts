import { env } from "cloudflare:workers";
import {
  type LandingHeroText,
  landingSettingsResponseSchema,
  publicLandingResponseSchema,
} from "@cic/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { customRole, errorOf, prepareClients, ROLES, type Role, request } from "./client-api";
import { sql } from "./client-fixtures";

const PATH = "/admin/landing";
const ADMIN: Role = "super-admin";
const HERO: LandingHeroText = {
  label: "Label contoh",
  title: "Judul contoh",
  highlight: "penutup contoh",
  lead: "Kalimat pembuka contoh.",
  primaryLabel: "Lihat layanan",
};
const visit = (limiter: unknown = { limit: async () => ({ success: true }) }) =>
  createApp().request("/api/v1/public/landing", {}, {
    ...env,
    PUBLIC_DIRECTORY_LIMITER: limiter,
  } as Env);
const shown = async () => publicLandingResponseSchema.parse(await (await visit()).json()).data.hero;
const settings = async () =>
  landingSettingsResponseSchema.parse(await (await request(ADMIN, "GET", PATH)).json()).data;
const save = (hero: unknown, version: number, role: Role | null = ADMIN) =>
  request(role, "PUT", PATH, { hero, version });
let auditStart = 0;
const audits = async () =>
  (
    await sql(
      "SELECT entity_type, metadata_json FROM audit_logs WHERE action = 'landing.updated' AND id > ? ORDER BY id",
      auditStart,
    ).all()
  ).results;

beforeEach(async () => {
  await sql(
    "UPDATE app_settings SET value_json = '{}', version = 1, updated_by = NULL, updated_at = 0",
  ).run();
  await prepareClients();
  auditStart =
    (await sql("SELECT COALESCE(MAX(id), 0) AS id FROM audit_logs").first<number>("id")) ?? 0;
});

describe("akses", () => {
  it("tanpa login ditolak, dan pengunjung tetap bisa membaca teksnya", async () => {
    expect((await request(null, "GET", PATH)).status).toBe(401);
    expect((await save(HERO, 1, null)).status).toBe(401);
    expect((await visit()).status).toBe(200);
  });

  it.each(ROLES.filter((role) => role !== ADMIN))("%s ditolak", async (role) => {
    expect((await request(role, "GET", PATH)).status).toBe(403);
    expect((await save(HERO, 1, role)).status).toBe(403);
    expect(await shown()).toBeNull();
  });

  it("cakupan own tidak cukup", async () => {
    const own = await customRole({ "master-data.manage": "own" });
    expect((await request(own, "GET", PATH)).status).toBe(403);
    expect((await save(HERO, 1, own)).status).toBe(403);
  });
});

describe("mengatur teks", () => {
  it("belum diatur: kosong, tanpa pengubah", async () => {
    expect(await settings()).toEqual({ hero: null, version: 1, lastChange: null });
    expect(await shown()).toBeNull();
  });

  it("langsung tampil sesudah disimpan, dan hanya nama kolomnya yang masuk audit", async () => {
    const response = await save({ ...HERO, title: "  Judul contoh " }, 1);
    expect(response.status).toBe(200);
    const saved = landingSettingsResponseSchema.parse(await response.json()).data;
    expect(saved).toMatchObject({ hero: HERO, version: 2 });
    expect(await settings()).toEqual(saved);
    expect(await shown()).toEqual(HERO);

    expect((await save({ ...HERO, lead: "Kalimat baru." }, 2)).status).toBe(200);
    expect(await audits()).toEqual([
      {
        entity_type: "landing",
        metadata_json: JSON.stringify({
          fields: ["label", "title", "highlight", "lead", "primaryLabel"],
        }),
      },
      { entity_type: "landing", metadata_json: JSON.stringify({ fields: ["lead"] }) },
    ]);
  });

  it("dari beberapa penyimpanan bersamaan hanya satu yang tersimpan", async () => {
    const titles = ["Satu", "Dua", "Tiga"];
    const responses = await Promise.all(titles.map((title) => save({ ...HERO, title }, 1)));
    const winner = responses.findIndex(({ status }) => status === 200);
    const refused = responses.filter(({ status }) => status !== 200);
    expect(refused).toHaveLength(2);
    for (const response of refused) expect((await errorOf(response)).code).toBe("STALE_VERSION");
    expect(await shown()).toEqual({ ...HERO, title: titles[winner] });
    expect(await audits()).toHaveLength(1);
  });

  it.each([
    ["kosong", { ...HERO, title: "   " }],
    ["terlalu panjang", { ...HERO, lead: "a".repeat(321) }],
    ["lebih dari satu baris", { ...HERO, lead: "Baris satu\nbaris dua" }],
    ["isian asing", { ...HERO, primaryHref: "https://contoh.test" }],
    ["tidak lengkap", { title: "Judul" }],
  ])("menolak isian %s", async (_name, hero) => {
    expect((await save(hero, 1)).status).toBe(400);
    expect(await shown()).toBeNull();
  });
});

describe("dibaca pengunjung", () => {
  it("hanya teksnya: tanpa versi, waktu, dan nama pengubah, serta tidak disimpan browser", async () => {
    await save(HERO, 1);
    const response = await visit();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ data: { hero: HERO } });
  });

  it("isi yang tidak sesuai bentuknya dianggap belum diatur", async () => {
    await sql(`UPDATE app_settings SET value_json = '{"hero":{"title":"Saja"}}'`).run();
    expect(await shown()).toBeNull();
    expect((await settings()).hero).toBeNull();
  });

  it("dibatasi per jaringan, terpisah dari direktori konsultan", async () => {
    const keys: string[] = [];
    const response = await visit({
      limit: async ({ key }: { key: string }) => {
        keys.push(key);
        return { success: false };
      },
    });
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(keys).toEqual([expect.stringMatching(/^teks-/)]);
  });
});
