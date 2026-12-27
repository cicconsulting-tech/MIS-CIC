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
  agendaCountSql,
  agendaSql,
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
import { addUser } from "./fixtures";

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
    expect(await response.clone().text()).not.toMatch(
      /"followUps"|"kind"|agenda|overdue|mine|never/i,
    );
    expect((await summary("qa")).clients).not.toHaveProperty("followUps");
    expect(await summary("qa")).not.toHaveProperty("agenda");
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
    expect((await summary("qa")).consultants).toMatchObject({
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

describe("agenda terdekat", () => {
  const agenda = async (role: Role) => (await summary(role)).agenda;

  it("memuat semua PIC, dikelompokkan menurut tanggal WIB sampai 10 hari ke depan", async () => {
    const before = await agenda("management");
    const placed = new Map<number, string>();
    for (const offset of [-1, 0, 1, 10, 11]) {
      const id = await client({ businessName: `Agenda ${offset}` });
      placed.set(offset, id);
      await followUp(id, offset === 0 ? "qa" : "operations", day(offset));
    }
    const after = await agenda("management");
    expect(after?.until).toBe(day(10));
    const added = (group: "overdue" | "today" | "upcoming") =>
      (after?.[group].total ?? 0) - (before?.[group].total ?? 0);
    expect([added("overdue"), added("today"), added("upcoming")]).toEqual([1, 1, 2]);
    expect(after?.today.items.find(({ clientId }) => clientId === placed.get(0))).toMatchObject({
      kind: "follow_up",
      businessName: "Agenda 0",
      pic: "Nama qa",
      dueOn: day(0),
    });
    expect(JSON.stringify(after)).not.toContain(placed.get(11));
  });

  it("dibatasi per kelompok, terlama lebih dulu, dengan jumlah sebenarnya", async () => {
    for (let index = 0; index < 12; index += 1) {
      await followUp(await client(), "operations", day(-20 - index));
      await followUp(await client(), "operations", day(2 + (index % 5)));
    }
    const found = await agenda("marketing");
    expect(found?.overdue.items).toHaveLength(5);
    expect(found?.overdue.items[0]?.dueOn).toBe(day(-31));
    expect(found?.overdue.total).toBeGreaterThanOrEqual(12);
    expect(found?.upcoming.items).toHaveLength(10);
    const dates = found?.upcoming.items.map(({ dueOn }) => dueOn) ?? [];
    expect(dates).toEqual(dates.toSorted());
  });

  it("jadwal klien yang diarsipkan tidak tampil", async () => {
    const id = await client();
    await followUp(id, "operations", day(0));
    expect(JSON.stringify(await agenda("operations"))).toContain(id);
    await setArchived("operations", id, "archive");
    expect(JSON.stringify(await agenda("operations"))).not.toContain(id);
  });
});

describe("expertise konsultan", () => {
  it("menghitung konsultan yang bersedia saja, terbanyak lebih dulu", async () => {
    const put = (id: string, isAvailable: number, archived: number | null, options: string[]) =>
      env.DB.batch([
        env.DB.prepare(
          `INSERT INTO consultants (id, code, user_id, nickname, gender, city_code, class_origin_option_id,
             cohort_option_id, joined_on, is_available, availability_confirmed_at, archived_at, created_at, updated_at)
           VALUES (?, ?, ?, 'Uji', 'male', '3201', 'uji-kelas', 'uji-angkatan', '2026-01-01', ?, 0, ?, 0, 0)`,
        ).bind(`k-${id}`, `CIC-K-900${id}`, `orang-${id}`, isAvailable, archived),
        ...options.map((option) =>
          env.DB.prepare(
            "INSERT INTO consultant_options (consultant_id, option_id) VALUES (?, ?)",
          ).bind(`k-${id}`, option),
        ),
      ]);
    await env.DB.batch(
      [
        ["uji-kelas", "class_origin"],
        ["uji-angkatan", "batch"],
        ["uji-sdm", "expertise"],
        ["uji-legal", "expertise"],
      ].map(([id, set]) =>
        env.DB.prepare(
          `INSERT INTO master_options (id, set_key, code, label, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, 0)`,
        ).bind(id, set, id, id),
      ),
    );
    for (const id of ["1", "2", "3", "4"]) await addUser({ id: `orang-${id}` });
    await put("1", 1, null, ["uji-legal", "uji-sdm"]);
    await put("2", 1, null, ["uji-legal"]);
    await put("3", 0, null, ["uji-sdm"]);
    await put("4", 1, 1, ["uji-sdm"]);
    expect((await summary("qa")).consultants).toEqual({
      total: 3,
      available: 2,
      expertise: [
        { id: "uji-legal", label: "uji-legal", total: 2 },
        { id: "uji-sdm", label: "uji-sdm", total: 1 },
      ],
    });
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
    await reader.load({ newSince: 0, today: day(0), until: day(10), followUpsOf: null });
    await reader.load({ newSince: 0, today: day(0), until: day(10), followUpsOf: "marketing" });
    expect(batches).toEqual([3, 12]);
  });

  it("agenda dicari lewat index tanggal, tanpa mengurutkan semuanya", async () => {
    const plan = async (sql: string, ...args: string[]) =>
      JSON.stringify(
        (
          await env.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`)
            .bind(...args)
            .all()
        ).results,
      );
    const range = [day(0), day(10)];
    for (const found of [
      await plan(agendaCountSql, ...range),
      await plan(agendaSql("overdue"), day(0)),
      await plan(agendaSql("today"), day(0)),
      await plan(agendaSql("upcoming"), ...range),
    ]) {
      expect(found).toMatch(/SEARCH f USING (COVERING )?INDEX ix_followups_due \(due_on/);
      expect(found).not.toContain("TEMP B-TREE");
    }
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
