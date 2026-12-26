import { env } from "cloudflare:workers";
import {
  type CrmBoard,
  crmBoardResponseSchema,
  type DashboardSummary,
  dashboardSummaryResponseSchema,
} from "@cic/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { STAGES, stageId } from "../src/modules/clients/domain/stages";
import { dateInWib } from "../src/modules/clients/domain/week";
import {
  D1ClientSummary,
  mineCountSql,
  mineSql,
} from "../src/modules/clients/infrastructure/d1-client-summary";
import {
  basic,
  created,
  customRole,
  errorOf,
  FULL,
  move,
  prepareClients,
  type Role,
  request,
  setArchived,
} from "./client-api";

beforeEach(prepareClients);

const DAY = 86_400_000;
const day = (offset: number) => dateInWib(Date.now() + offset * DAY);
const client = async (changes = {}) => (await created("operations", basic(changes))).id;
const followUp = (id: string, pic: string, dueOn: string) =>
  env.DB.prepare(
    `INSERT INTO client_followups (id, client_id, pic_user_id, due_on, created_by, created_at)
     VALUES (?, ?, ?, ?, 'operations', 1)`,
  )
    .bind(crypto.randomUUID(), id, pic, dueOn)
    .run();
const get = (role: Role | null) => request(role, "GET", "/dashboard/summary");
const summary = async (role: Role): Promise<DashboardSummary> => {
  const response = await get(role);
  expect(response.status, await response.clone().text()).toBe(200);
  return dashboardSummaryResponseSchema.parse(await response.json()).data;
};
const mine = async (role: Role) => (await summary(role)).clients?.followUps?.mine;
const figures = async (role: Role): Promise<CrmBoard["figures"]> =>
  crmBoardResponseSchema.parse(await (await request(role, "GET", "/crm/board")).json()).data
    .figures;

describe("siapa yang boleh", () => {
  it("tanpa login 401, konsultan 403 tanpa angka apa pun", async () => {
    expect((await get(null)).status).toBe(401);
    const response = await get("consultant");
    expect(response.status).toBe(403);
    expect(await errorOf(response)).toMatchObject({ code: "FORBIDDEN" });
  });

  it("cakupan selain all tidak membuka bagian mana pun", async () => {
    const assigned = await customRole({
      "clients.read": "assigned",
      "clients.notes.read": "all",
      "consultants.read": "own",
    });
    expect((await get(assigned)).status).toBe(403);
  });

  it("setiap bagian mengikuti izinnya sendiri", async () => {
    const onlyClients = await customRole({ "clients.read": "all", "consultants.read": "own" });
    const clients = await summary(onlyClients);
    expect(clients.clients).toBeDefined();
    expect(clients).not.toHaveProperty("consultants");
    const onlyConsultants = await customRole({
      "clients.read": "assigned",
      "consultants.read": "all",
    });
    expect(await summary(onlyConsultants)).not.toHaveProperty("clients");
  });

  it("QA tidak menerima angka atau isi follow up, juga bila ia PIC-nya", async () => {
    await followUp(await client(), "qa", day(-1));
    const response = await get("qa");
    expect(await response.clone().text()).not.toMatch(/follow_?ups|overdue|mine|never/i);
    expect((await summary("qa")).clients).not.toHaveProperty("followUps");
  });

  it("tidak memuat kontak, keuangan, atau catatan, dan tidak disimpan browser", async () => {
    await followUp(await client(FULL), "marketing", day(0));
    for (const role of ["super-admin", "management", "operations", "marketing", "qa"] as const) {
      const response = await get(role);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.text()).not.toMatch(
        /Pemilik Rahasia|\+6200|Direktur|rahasia|revenue|qualified|contoh\.test/i,
      );
    }
  });
});

describe("angka klien dan konsultan", () => {
  it("sama dengan papan CRM", async () => {
    const reached = await client();
    for (let index = 1; index < 7; index += 1)
      await move(
        reached,
        stageId(STAGES[index - 1]?.key ?? "lead_in"),
        stageId(STAGES[index]?.key ?? "lead_in"),
      );
    await followUp(await client(), "marketing", day(-2));
    const archived = await client();
    await setArchived("operations", archived, "archive");
    const { clients } = await summary("operations");
    const board = await figures("operations");
    expect(clients?.newThisWeek).toBe(board.newThisWeek);
    expect(clients?.agreement).toEqual(board.agreement);
    expect(clients?.agreement.reached).toBeGreaterThan(0);
    expect(clients?.followUps).toMatchObject(board.followUps ?? {});
  });

  it("corong memuat semua tahap menurut urutannya, dan arsip tidak dihitung", async () => {
    const totalOf = async (key: string) =>
      (await summary("qa")).clients?.stages.find((stage) => stage.key === key)?.total ?? 0;
    const before = await totalOf("lead_in");
    const id = await client();
    expect(await totalOf("lead_in")).toBe(before + 1);
    await setArchived("operations", id, "archive");
    expect(await totalOf("lead_in")).toBe(before);
    const stages = (await summary("qa")).clients?.stages ?? [];
    expect(stages.map(({ key }) => key)).toEqual(STAGES.map(({ key }) => key));
    expect(stages.filter(({ isOnBoard }) => !isOnBoard).map(({ key }) => key)).toEqual([
      "completed",
      "lost",
    ]);
  });

  it("konsultan sama dengan jumlah di Database Konsultan", async () => {
    const totalOf = async (availability: string) => {
      const response = await request("qa", "GET", `/consultants?availability=${availability}`);
      return ((await response.json()) as { meta: { total: number } }).meta.total;
    };
    expect((await summary("qa")).consultants).toEqual({
      total: await totalOf("all"),
      available: await totalOf("available"),
    });
  });
});

describe("follow up milik pengguna", () => {
  it("hanya miliknya; hari ini dan terlambat terpisah, yang akan datang tidak tampil", async () => {
    const pic = await customRole({ "clients.read": "all", "clients.notes.read": "all" });
    const [late, older, today, later, other] = [
      await client({ businessName: "Telat" }),
      await client({ businessName: "Lebih telat" }),
      await client({ businessName: "Hari ini" }),
      await client(),
      await client(),
    ];
    await followUp(late, pic, day(-1));
    await followUp(older, pic, day(-5));
    await followUp(today, pic, day(0));
    await followUp(later, pic, day(1));
    await followUp(other, "marketing", day(-1));
    const found = await mine(pic);
    expect(found?.overdue.total).toBe(2);
    expect(found?.overdue.items.map(({ businessName }) => businessName)).toEqual([
      "Lebih telat",
      "Telat",
    ]);
    expect(found?.today).toMatchObject({
      total: 1,
      items: [{ clientId: today, businessName: "Hari ini", stage: "Lead masuk", dueOn: day(0) }],
    });
    expect(JSON.stringify(await mine("marketing"))).not.toContain(late);
  });

  it("jadwal yang dihentikan karena klien diarsipkan tidak dihitung", async () => {
    const pic = await customRole({ "clients.read": "all", "clients.notes.read": "all" });
    const id = await client();
    await followUp(id, pic, day(-1));
    expect((await mine(pic))?.overdue.total).toBe(1);
    await setArchived("operations", id, "archive");
    expect((await mine(pic))?.overdue).toEqual({ total: 0, items: [] });
  });

  it("paling banyak 10 disebut, dengan jumlah sebenarnya", async () => {
    const pic = await customRole({ "clients.read": "all", "clients.notes.read": "all" });
    for (let index = 0; index < 12; index += 1) await followUp(await client(), pic, day(-1));
    const found = await mine(pic);
    expect(found?.overdue.total).toBe(12);
    expect(found?.overdue.items).toHaveLength(10);
  });
});

describe("pemakaian D1", () => {
  it("satu batch, dan tanpa izin catatan follow up tidak dibaca", async () => {
    const batches: number[] = [];
    const counting = new Proxy(env.DB, {
      get(target, name) {
        const value = Reflect.get(target, name);
        if (name === "batch")
          return (statements: D1PreparedStatement[]) => {
            batches.push(statements.length);
            return target.batch(statements);
          };
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const reader = new D1ClientSummary(counting);
    await reader.load({ newSince: 0, today: day(0), followUpsOf: null });
    await reader.load({ newSince: 0, today: day(0), followUpsOf: "marketing" });
    expect(batches).toEqual([3, 8]);
  });

  it("follow up pribadi dicari lewat index PIC dan tanggalnya", async () => {
    const plan = async (sql: string) =>
      JSON.stringify(
        (await env.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`).bind("marketing", day(0)).all()).results,
      );
    for (const sql of [mineCountSql, mineSql("="), mineSql("<")])
      expect(await plan(sql)).toMatch(/ix_followups_open \(pic_user_id=\? AND due_on[<=]/);
  });
});
