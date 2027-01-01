import { env } from "cloudflare:workers";
import {
  EXPECTED_ACTOR_HEADER,
  type OptionImportResult,
  type OptionImportRow,
  optionImportResponseSchema,
} from "@cic/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import type { Actor } from "../src/kernel/actor";
import { createImportOptions } from "../src/modules/master-data/application/import-options";
import { D1OptionImportStore } from "../src/modules/master-data/infrastructure/d1-option-import-store";
import { D1OptionRepository } from "../src/modules/master-data/infrastructure/d1-option-repository";
import { addUser, admin } from "./fixtures";

const post = (
  rows: unknown[],
  { dryRun = false, actor = admin as Actor | null, bindings = {} as object } = {},
) =>
  createApp({ resolveActor: async () => actor }).request(
    "/api/v1/admin/options/import",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "same-origin",
        [EXPECTED_ACTOR_HEADER]: actor?.userId ?? "",
      },
      body: JSON.stringify({ dryRun, rows }),
    },
    { ...env, ...bindings } as Env,
  );
const send = async (rows: OptionImportRow[], dryRun = false): Promise<OptionImportResult[]> =>
  optionImportResponseSchema.parse(await (await post(rows, { dryRun })).json()).data;
const summary = (results: OptionImportResult[]) =>
  results.map(({ status, code }) => [status, code]);
const saved = async () =>
  (
    await env.DB.prepare(
      "SELECT set_key, code, label, sort_order, is_active FROM master_options ORDER BY set_key, sort_order",
    ).all()
  ).results;
const audits = (action: string) =>
  env.DB.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action = ?").bind(action).first("n");
const row = (label: string, set: OptionImportRow["set"] = "expertise") => ({ set, label });

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM master_options"),
    env.DB.prepare("DELETE FROM audit_logs"),
  ]);
  await addUser({ id: admin.userId });
});

describe("impor kategori & pilihan", () => {
  it("menyimpan berurutan di kelompoknya, dengan kode buatan server dan audit setiap pilihan", async () => {
    const rows = [row("Legal & Akad"), row("SDM"), row("SDM", "business_sector")];
    expect(summary(await send(rows))).toEqual([
      ["imported", "legal-akad"],
      ["imported", "sdm"],
      ["imported", "sdm"],
    ]);
    expect(await saved()).toEqual([
      { set_key: "business_sector", code: "sdm", label: "SDM", sort_order: 1, is_active: 1 },
      {
        set_key: "expertise",
        code: "legal-akad",
        label: "Legal & Akad",
        sort_order: 1,
        is_active: 1,
      },
      { set_key: "expertise", code: "sdm", label: "SDM", sort_order: 2, is_active: 1 },
    ]);
    expect(await audits("master-option.created")).toBe(3);
    expect(await audits("master-option.imported")).toBe(1);
  });

  it("kiriman ulang dilewati tanpa mengubah nama, urutan, atau status", async () => {
    await send([row("SDM"), row("Pajak")]);
    await env.DB.prepare("UPDATE master_options SET is_active = 0 WHERE code = 'pajak'").run();
    const before = await saved();
    expect(summary(await send([row("sdm"), row("Pajak")]))).toEqual([
      ["exists", "sdm"],
      ["archived", "pajak"],
    ]);
    expect(await saved()).toEqual(before);
  });

  it("mengenali pilihan yang namanya pernah diganti, dan menolak kode yang bentrok", async () => {
    await send([row("SDM")]);
    await env.DB.prepare("UPDATE master_options SET label = 'Sumber Daya Manusia'").run();
    const results = await send([row("Sumber daya manusia"), row("SDM"), row("Pajak")]);
    expect(summary(results)).toEqual([
      ["exists", "sdm"],
      ["failed", null],
      ["ready", null],
    ]);
    expect(results[1]?.issues[0]?.message).toContain("Sumber Daya Manusia");
  });

  it("pemeriksaan dan baris berulang tidak menyimpan apa pun", async () => {
    expect(summary(await send([row("Pajak")], true))).toEqual([["ready", null]]);
    expect(summary(await send([row("Pajak"), row("PAJAK")]))).toEqual([
      ["ready", null],
      ["failed", null],
    ]);
    expect(await saved()).toEqual([]);
    expect(await audits("master-option.import-checked")).toBe(2);
  });

  it.each([true, false])("nama tanpa kode ditolak sebelum menulis, dryRun=%s", async (dryRun) => {
    // Lolos pemeriksaan isian karena termasuk huruf, tetapi habis saat dijadikan kode.
    const results = await send([row("\uFF9E\uFF9F"), row("Pajak")], dryRun);
    expect(summary(results)).toEqual([
      ["failed", null],
      ["ready", null],
    ]);
    expect(results[0]?.issues).toEqual([
      { field: "label", message: expect.stringContaining("tidak bisa dijadikan kode") },
    ]);
    expect(await saved()).toEqual([]);
    expect(await audits("master-option.imported")).toBe(0);
  });

  it("menambah lewat layar juga menolak nama tanpa kode", async () => {
    const response = await createApp({ resolveActor: async () => admin }).request(
      "/api/v1/admin/options",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Sec-Fetch-Site": "same-origin",
          [EXPECTED_ACTOR_HEADER]: admin.userId,
        },
        body: JSON.stringify(row("\uFF9E\uFF9F")),
      },
      env,
    );
    expect(response.status).toBe(400);
    expect(await saved()).toEqual([]);
  });

  it("dua impor bersamaan menghasilkan satu pilihan", async () => {
    const store = new D1OptionImportStore(env.DB, new D1OptionRepository(env.DB));
    const save = store.createMany.bind(store);
    vi.spyOn(store, "createMany").mockImplementationOnce(async (...input) => {
      await send([row("Pajak")]);
      return save(...input);
    });
    const run = createImportOptions({ store, newId: () => crypto.randomUUID(), now: () => 1 });
    expect(summary(await run(admin, { dryRun: false, rows: [row("Pajak")] }))).toEqual([
      ["exists", "pajak"],
    ]);
    expect(await saved()).toHaveLength(1);
  });

  it("hanya pengelola kategori, isian ketat, dan tertutup di lingkungan yang tidak dikenal", async () => {
    const rows = [row("Pajak")];
    expect((await post(rows, { actor: null })).status).toBe(401);
    expect((await post(rows, { actor: { ...admin, permissions: new Map() } })).status).toBe(403);
    expect((await post([{ ...row("Pajak"), code: "lain" }])).status).toBe(400);
    expect((await post([{ set: "tidak-ada", label: "Pajak" }])).status).toBe(400);
    const closed = await post(rows, { bindings: { APP_ENV: "staging" } });
    expect(closed.status).toBe(403);
    expect(await closed.text()).toContain("massal kategori");
    expect(await saved()).toEqual([]);
  });
});
