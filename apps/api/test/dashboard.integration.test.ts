import { env } from "cloudflare:workers";
import {
  type CrmBoard,
  crmBoardResponseSchema,
  type DashboardSummary,
  dashboardSummaryResponseSchema,
  EXPECTED_ACTOR_HEADER,
} from "@cic/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { STAGES, stageId } from "../src/modules/clients/domain/stages";
import { dateInWib } from "../src/modules/clients/domain/week";
import {
  agendaCountSql,
  agendaSql,
  D1ClientSummary,
  mineCountSql,
  mineNextSql,
} from "../src/modules/clients/infrastructure/d1-client-summary";
import { EXPERTISE } from "../src/modules/consultants/infrastructure/d1-consultant-summary";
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
    for (const grants of [
      { "consultants.read": "all" },
      { "clients.read": "assigned", "clients.notes.read": "all", "consultants.read": "all" },
    ] as const) {
      const found = await summary(await customRole(grants));
      expect(Object.keys(found).sort()).toEqual(["consultants", "today"]);
    }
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

describe("pengguna yang membuka layarnya", () => {
  const app = createApp();
  /** `session`: yang masuk menurut cookie. `opener`: yang disebut layarnya. */
  const open = async (session: Role, opener: string | null) => {
    const statements: string[] = [];
    const db = new Proxy(env.DB, {
      get(target, name) {
        const value = Reflect.get(target, name);
        if (name === "prepare")
          return (sql: string) => {
            statements.push(sql);
            return target.prepare(sql);
          };
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const response = await app.request(
      "/api/v1/dashboard/summary",
      {
        headers: {
          "Sec-Fetch-Site": "same-origin",
          Cookie: `__Host-cic_session=sesi-${session}`,
          ...(opener !== null && { [EXPECTED_ACTOR_HEADER]: opener }),
        },
      },
      { ...env, DB: db },
    );
    const reads = statements.filter((sql) => /\b(clients|client_\w+|consultants?)\b/.test(sql));
    return { response, reads };
  };

  it.each([
    ["QA membuka, Marketing yang masuk", "marketing", "qa", "ACTOR_MISMATCH"],
    ["Marketing membuka, QA yang masuk", "qa", "marketing", "ACTOR_MISMATCH"],
    ["tanpa menyebut pembukanya", "marketing", null, "CONFLICT"],
  ] as const)("%s: ditolak 409 sebelum ringkasan dibaca", async (_, session, opener, code) => {
    await followUp(await client({ businessName: "Milik Marketing" }), "marketing", day(0));
    const { response, reads } = await open(session, opener);
    expect(response.status).toBe(409);
    const text = await response.clone().text();
    expect(text).not.toMatch(/Milik Marketing|today|agenda/);
    expect(await errorOf(response)).toMatchObject({ code });
    expect(reads).toEqual([]);
  });

  it("tanpa izin tetap 403, juga sebelum ringkasan dibaca", async () => {
    const { response, reads } = await open("consultant", "marketing");
    expect(response.status).toBe(403);
    expect(reads).toEqual([]);
  });

  it("orang yang sama dilayani, dan pemeriksaan di atas memang melihat pembacaannya", async () => {
    const { response, reads } = await open("marketing", "marketing");
    expect(response.status).toBe(200);
    expect(reads.length).toBeGreaterThan(0);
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
  const pic = () => customRole({ "clients.read": "all", "clients.notes.read": "all" });

  it("hanya angka miliknya, dan yang paling lama lewat tenggat sebagai pintasan", async () => {
    const me = await pic();
    const oldest = await client({ businessName: "Paling lama" });
    await followUp(await client(), me, day(-1));
    await followUp(oldest, me, day(-5));
    await followUp(await client(), me, day(0));
    await followUp(await client(), me, day(1));
    const other = await client();
    await followUp(other, "marketing", day(-30));
    expect(await mine(me)).toEqual({
      today: 1,
      overdue: 2,
      next: {
        clientId: oldest,
        code: expect.any(String),
        businessName: "Paling lama",
        stage: "Lead masuk",
        dueOn: day(-5),
      },
    });
    expect((await mine("marketing"))?.next?.clientId).toBe(other);
  });

  it("tanpa yang lewat tenggat, pintasannya yang hari ini dan paling dulu dijadwalkan", async () => {
    const me = await pic();
    const first = await client();
    await followUp(first, me, day(0));
    await followUp(await client(), me, day(0));
    const found = await mine(me);
    expect(found).toMatchObject({ today: 2, overdue: 0, next: { clientId: first } });
  });

  it("yang akan datang, dihentikan, atau milik orang lain tidak menjadi pintasan", async () => {
    const me = await pic();
    await followUp(await client(), me, day(1));
    const archived = await client();
    await followUp(archived, me, day(-1));
    expect((await mine(me))?.overdue).toBe(1);
    await setArchived("operations", archived, "archive");
    expect(await mine(me)).toEqual({ today: 0, overdue: 0, next: null });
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
  const expertise = async () => (await summary("qa")).consultants?.expertise;
  let people = 0;
  const option = (id: string, set = "expertise", order = 0, isActive = 1) =>
    env.DB.prepare(
      `INSERT INTO master_options (id, set_key, code, label, sort_order, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 0) ON CONFLICT DO NOTHING`,
    ).bind(id, set, id, id, order, isActive);
  const consultant = async (options: string[], isAvailable = 1, archived: number | null = null) => {
    people += 1;
    const id = `ahli-${people}`;
    await addUser({ id });
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO consultants (id, code, user_id, nickname, gender, city_code, class_origin_option_id,
           cohort_option_id, joined_on, is_available, availability_confirmed_at, archived_at, created_at, updated_at)
         VALUES (?, ?, ?, 'Uji', 'male', '3201', 'uji-kelas', 'uji-angkatan', '2026-01-01', ?, 0, ?, 0, 0)`,
      ).bind(id, `CIC-K-${9000 + people}`, id, isAvailable, archived),
      ...options.map((value) =>
        env.DB.prepare(
          "INSERT INTO consultant_options (consultant_id, option_id) VALUES (?, ?)",
        ).bind(id, value),
      ),
    ]);
  };
  beforeEach(async () => {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM consultant_options"),
      env.DB.prepare("DELETE FROM consultants"),
      env.DB.prepare("DELETE FROM master_options WHERE id LIKE 'uji-%'"),
      option("uji-kelas", "class_origin"),
      option("uji-angkatan", "batch"),
      option("uji-bidang", "business_sector"),
    ]);
  });

  it("menghitung pasangan konsultan dan expertise dari yang bersedia saja", async () => {
    await env.DB.batch([option("uji-sdm"), option("uji-legal"), option("uji-lama")]);
    await consultant(["uji-legal", "uji-sdm", "uji-bidang"]);
    await consultant(["uji-legal", "uji-lama"]);
    await consultant(["uji-sdm"], 0);
    await consultant(["uji-sdm"], 1, 1);
    await env.DB.prepare("UPDATE master_options SET is_active = 0 WHERE id = 'uji-lama'").run();
    expect((await summary("qa")).consultants).toEqual({
      total: 3,
      available: 2,
      expertise: {
        consultants: 2,
        assignments: 4,
        top: [
          { id: "uji-legal", label: "uji-legal", isActive: true, total: 2 },
          { id: "uji-lama", label: "uji-lama", isActive: false, total: 1 },
          { id: "uji-sdm", label: "uji-sdm", isActive: true, total: 1 },
        ],
        others: { categories: 0, assignments: 0 },
      },
    });
  });

  it("lebih dari 50 kategori: tujuh disebut, sisanya utuh di Lainnya dan di pembaginya", async () => {
    const ids = Array.from({ length: 60 }, (_, index) => `uji-${String(index).padStart(2, "0")}`);
    await env.DB.batch(ids.map((id) => option(id)));
    await consultant(ids);
    await consultant(ids.slice(-3));
    const found = await expertise();
    expect(found).toMatchObject({
      consultants: 2,
      assignments: 63,
      others: { categories: 53, assignments: 53 },
    });
    // Yang jumlahnya sama diurutkan menurut urutan pilihan, lalu ID.
    expect(found?.top.map(({ id, total }) => [id, total])).toEqual([
      ["uji-57", 2],
      ["uji-58", 2],
      ["uji-59", 2],
      ["uji-00", 1],
      ["uji-01", 1],
      ["uji-02", 1],
      ["uji-03", 1],
    ]);
    expect(await expertise()).toEqual(found);
  });

  it("tepat tujuh kategori tidak menyisakan Lainnya, dan urutan pilihan menentukan", async () => {
    const ids = Array.from({ length: 7 }, (_, index) => `uji-${index}`);
    await env.DB.batch(ids.map((id, index) => option(id, "expertise", 7 - index)));
    await consultant(ids);
    const found = await expertise();
    expect(found?.others).toEqual({ categories: 0, assignments: 0 });
    expect(found?.top.map(({ id }) => id)).toEqual(ids.toReversed());
  });

  it("bersedia tanpa expertise berbeda dari tidak ada yang bersedia", async () => {
    const none = { assignments: 0, top: [], others: { categories: 0, assignments: 0 } };
    await consultant(["uji-bidang"]);
    expect((await summary("qa")).consultants).toEqual({
      total: 1,
      available: 1,
      expertise: { consultants: 0, ...none },
    });
    await env.DB.prepare("UPDATE consultants SET is_available = 0").run();
    expect((await summary("qa")).consultants).toMatchObject({ total: 1, available: 0 });
  });
});

describe("pemakaian D1", () => {
  it("expertise dibaca mulai dari konsultannya, bukan setiap pilihan untuk setiap orang", async () => {
    const { results } = await env.DB.prepare(`EXPLAIN QUERY PLAN ${EXPERTISE}`).all();
    const plan = JSON.stringify(results);
    expect(plan).toMatch(/SEARCH co USING [^"]*INDEX [^"]*\(consultant_id=\?\)/);
    expect(plan).not.toMatch(/\(consultant_id=\? AND option_id=\?\)|SCAN co\b/);
  });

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
    expect(batches).toEqual([3, 11]);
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
    for (const sql of [mineCountSql, mineNextSql]) {
      expect(await plan(sql)).toMatch(/ix_followups_open \(pic_user_id=\? AND due_on</);
      expect(await plan(sql)).not.toContain("TEMP B-TREE");
    }
  });
});
