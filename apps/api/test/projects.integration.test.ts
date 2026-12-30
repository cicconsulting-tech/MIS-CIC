import { env } from "cloudflare:workers";
import {
  projectFormOptionsResponseSchema,
  projectMemberOptionsResponseSchema,
} from "@cic/contracts";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dateInWib } from "../src/modules/clients/domain/week";
import {
  auditOf,
  errorOf,
  move,
  type Role,
  request,
  requestRacing,
  rowOf,
  setArchived,
  updated,
} from "./client-api";
import {
  createProject,
  detail,
  leads,
  newProject,
  post,
  prepareProjects,
  projectBody,
  readyClient,
  rowsOf,
  saved,
  seats,
  sql,
  stateOf,
  untouched,
} from "./project-api";

beforeEach(prepareProjects);

const YEAR = dateInWib(Date.now()).slice(0, 4);
const totals = () =>
  rowsOf(
    `SELECT (SELECT COUNT(*) FROM projects) AS projects,
       (SELECT COUNT(*) FROM project_members) AS members,
       (SELECT COUNT(*) FROM audit_logs WHERE entity_type = 'project') AS audits,
       (SELECT last_value FROM number_sequences WHERE scope_key = ?) AS number`,
    `project:${YEAR}`,
  );
const savesNothing = async (attempt: () => Promise<Response>) => {
  const before = await totals();
  const response = await attempt();
  expect(await totals()).toEqual(before);
  return response;
};
const memberId = async (id: string, userId: string) =>
  String((await seats(id)).find((seat) => seat.userId === userId)?.id);

describe("membuat proyek", () => {
  it("menyimpan proyek, tim, dan audit, tanpa menyentuh klien (P5)", async () => {
    const client = await readyClient();
    const before = [await rowOf(client), await auditOf(client)];
    const project = await createProject(client, {
      startsOn: "2026-12-28",
      targetEndsOn: "2027-01-28",
      members: [
        { userId: "k2", role: "consultant" },
        { userId: "qa", role: "qa" },
      ],
    });
    expect(project.code).toMatch(new RegExp(`^CIC-PRJ-${YEAR}-\\d{4}$`));
    expect(await detail("operations", project.id)).toMatchObject({
      scope: "all",
      type: "assessment",
      status: "preparation",
      startsOn: "2026-12-28",
      leadName: "Nama consultant",
      central: { name: "Pra-assessment Rahasia", client: { id: client, isClosed: false } },
      members: [
        { name: "Nama consultant", role: "lead", origin: "regional" },
        { name: "Nama k2", role: "consultant", origin: "regional" },
        { name: "Nama qa", role: "qa", origin: "central" },
      ],
      manage: { version: 1, nextStatuses: ["running", "cancelled"] },
    });
    expect([await rowOf(client), await auditOf(client)]).toEqual(before);
    const [audit] = (await stateOf(project.id)).audits;
    expect(audit).toMatchObject({ action: "project.created", actor_user_id: "operations" });
    expect(JSON.stringify(audit)).not.toMatch(/Rahasia|Usaha Contoh/);
  });

  it("kiriman ulang mengembalikan proyek yang sama, juga saat bersamaan (P1)", async () => {
    const body = projectBody(await readyClient());
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => post("operations", "", body)),
    );
    const results = (await Promise.all(responses.map((response) => response.json()))) as {
      data: { id: string; status: string };
    }[];
    expect(new Set(results.map(({ data }) => data.id)).size).toBe(1);
    expect(results.filter(({ data }) => data.status === "created")).toHaveLength(1);
    // Pengguna lain dengan ID permintaan yang sama tidak menemukan proyek orang itu.
    const other = await post("super-admin", "", body);
    expect(other.status).toBe(201);
  });

  it("50 proyek bersamaan mendapat kode berurutan tanpa celah (P1)", async () => {
    const client = await readyClient();
    const codes = (await Promise.all(Array.from({ length: 50 }, () => createProject(client)))).map(
      ({ code }) => Number(code.slice(-4)),
    );
    codes.sort((a, b) => a - b);
    expect(codes).toEqual(codes.map((_, index) => (codes[0] ?? 0) + index));
  });

  it.each([
    ["belum dinilai", async () => readyClient({ qualification: "needs_data" })],
    ["tidak layak", async () => readyClient({ qualification: "not_qualified" })],
    ["tidak ada", async () => "tidak-ada"],
    [
      "tidak lanjut",
      async () => {
        const id = await readyClient();
        await move(id, "stage-lead-in", "stage-lost", "Alasan");
        return id;
      },
    ],
    [
      "terarsip",
      async () => {
        const id = await readyClient();
        expect((await setArchived("operations", id, "archive")).status).toBe(200);
        return id;
      },
    ],
  ])("klien yang %s ditolak di isiannya (P6)", async (_, prepare) => {
    const client = await prepare();
    const response = await savesNothing(() => post("operations", "", projectBody(client)));
    expect(response.status).toBe(400);
    expect(Object.keys((await errorOf(response)).fields ?? {})).toEqual(["clientId"]);
  });

  it.each([
    [{ leadUserId: "sibuk" }, "leadUserId"],
    [{ leadUserId: "arsip" }, "leadUserId"],
    [{ leadUserId: "k-nonaktif" }, "leadUserId"],
    [{ leadUserId: "operations" }, "leadUserId"],
    [{ leadUserId: "tidak-ada" }, "leadUserId"],
    [{ members: [{ userId: "sibuk", role: "consultant" }] }, "members"],
    [{ members: [{ userId: "k2", role: "qa" }] }, "members"],
    [{ members: [{ userId: "marketing", role: "qa" }] }, "members"],
    [{ members: [{ userId: "consultant", role: "consultant" }] }, "members"],
  ])("%o ditolak di isiannya (P2)", async (changes, field) => {
    const client = await readyClient();
    const response = await savesNothing(() => post("operations", "", projectBody(client, changes)));
    expect(response.status).toBe(400);
    expect(Object.keys((await errorOf(response)).fields ?? {})).toEqual([field]);
  });

  it("pendampingan selalu ditolak, juga lewat API langsung (P6)", async () => {
    const client = await readyClient();
    const response = await savesNothing(() =>
      post("super-admin", "", projectBody(client, { type: "engagement" })),
    );
    expect(response.status).toBe(422);
    const options = await request("operations", "GET", "/projects/form-options?type=engagement");
    expect(options.status).toBe(422);
  });

  it.each([
    [
      "klien berhenti Layak",
      "UPDATE clients SET qualification = 'needs_data' WHERE id = ?1",
      "clientId",
    ],
    ["klien diarsipkan", "UPDATE clients SET archived_at = 1 WHERE id = ?1", "clientId"],
    [
      "ketua menjadi tidak bersedia",
      "UPDATE consultants SET is_available = 0 WHERE user_id = 'k3' AND ?1 = ?1",
      "leadUserId",
    ],
  ])("%s tepat sebelum disimpan: ditolak tanpa sisa (P10)", async (_, rival, field) => {
    const client = await readyClient();
    const response = await savesNothing(async () =>
      requestRacing(
        sql(rival, client),
        "POST",
        "/projects",
        projectBody(client, { leadUserId: "k3" }),
        // Nomor, proyek, penjaga, anggota, penjaga jumlah, dan audit.
        { size: 6 },
      ),
    );
    await sql("UPDATE consultants SET is_available = 1 WHERE user_id = 'k3'").run();
    expect(response.status).toBe(400);
    expect(Object.keys((await errorOf(response)).fields ?? {})).toEqual([field]);
  });

  describe("peran QA dicabut tepat sebelum disimpan (P10)", () => {
    const revoke = "DELETE FROM user_roles WHERE user_id = 'qa' AND role_id = 'role-qa'";
    afterEach(async () => {
      await sql(
        "INSERT INTO user_roles (user_id, role_id, granted_at) VALUES ('qa', 'role-qa', 0) ON CONFLICT DO NOTHING",
      ).run();
    });

    it("membuat proyek: proyek, seluruh tim, audit, dan nomornya batal", async () => {
      const client = await readyClient();
      const body = projectBody(client, {
        members: [
          { userId: "k2", role: "consultant" },
          { userId: "qa", role: "qa" },
        ],
      });
      const response = await savesNothing(async () =>
        requestRacing(sql(revoke), "POST", "/projects", body, { size: 6 }),
      );
      expect(await rowsOf("SELECT 1 FROM user_roles WHERE user_id = 'qa'")).toEqual([]);
      expect(response.status).toBe(400);
      expect(Object.keys((await errorOf(response)).fields ?? {})).toEqual(["members"]);
    });

    it("menambah anggota: versi, keanggotaan, dan audit proyek tidak berubah", async () => {
      const id = await newProject();
      const response = await untouched(id, async () =>
        requestRacing(
          sql(revoke),
          "POST",
          `/projects/${id}/members`,
          { version: 1, userId: "qa", role: "qa" },
          // Versi, penjaga, anggota, penjaga jumlah, lalu audit.
          { size: 5 },
        ),
      );
      expect(await rowsOf("SELECT 1 FROM user_roles WHERE user_id = 'qa'")).toEqual([]);
      expect(response.status).toBe(400);
      expect(Object.keys((await errorOf(response)).fields ?? {})).toEqual(["userId"]);
    });
  });

  it.each(["management", "qa", "marketing", "consultant"] as Role[])(
    "%s tidak bisa membuat, mengubah, atau melihat pilihannya",
    async (role) => {
      const id = await newProject({ members: [{ userId: "qa", role: "qa" }] });
      const attempts = [
        ["POST", "/projects", projectBody("x")],
        [
          "PATCH",
          `/projects/${id}`,
          { version: 1, name: "Lain", startsOn: null, targetEndsOn: null },
        ],
        ["POST", `/projects/${id}/status`, { version: 1, status: "running" }],
        ["POST", `/projects/${id}/members`, { version: 1, userId: "k2", role: "consultant" }],
        ["POST", `/projects/${id}/members/x/remove`, { version: 1 }],
        ["POST", `/projects/${id}/lead`, { version: 1, userId: "k2", previousLead: "leave" }],
        ["GET", "/projects/form-options?type=assessment", undefined],
        ["GET", "/projects/member-options?role=lead", undefined],
      ] as const;
      for (const [method, path, body] of attempts)
        expect((await untouched(id, () => request(role, method, path, body))).status).toBe(403);
    },
  );
});

describe("pilihan formulir", () => {
  it("klien Layak tanpa kontak, dan konsultan bersedia tanpa kontak", async () => {
    const name = `Pilihan ${crypto.randomUUID()}`;
    const ready = await readyClient({ businessName: name });
    const waiting = await readyClient({ businessName: `${name} B`, qualification: "needs_data" });
    const rejected = await readyClient({
      businessName: `${name} C`,
      qualification: "not_qualified",
    });
    const archived = await readyClient({ businessName: `${name} D`, qualification: "needs_data" });
    await sql("UPDATE clients SET archived_at = 1 WHERE id = ?", archived).run();
    const clients = await request(
      "operations",
      "GET",
      `/projects/form-options?type=assessment&q=${encodeURIComponent(name)}`,
    );
    expect(await clients.json()).toEqual({
      data: {
        clients: [{ id: ready, code: expect.any(String), businessName: name, hasMember: false }],
        // Yang terarsip tidak disebut; yang lain disebut sebabnya.
        notReady: [
          [waiting, "B", "needs_data"],
          [rejected, "C", "not_qualified"],
        ].map(([id, suffix, reason]) => ({
          id,
          code: expect.any(String),
          businessName: `${name} ${suffix}`,
          hasMember: false,
          reason,
        })),
      },
    });
    const people = async (role: string) =>
      (
        (await (
          await request("operations", "GET", `/projects/member-options?role=${role}`)
        ).json()) as {
          data: { userId: string }[];
        }
      ).data;
    expect((await people("consultant")).map(({ userId }) => userId).sort()).toEqual([
      "consultant",
      "k2",
      "k3",
    ]);
    expect(await people("qa")).toEqual([{ userId: "qa", name: "Nama qa", origin: "central" }]);
  });

  it("konsultan yang belum bisa ditugaskan disebut sebabnya, tanpa kontak dan tanpa yang terarsip", async () => {
    await sql("DELETE FROM user_roles WHERE user_id = 'k3'").run();
    try {
      const response = await request("operations", "GET", "/projects/member-options?role=lead");
      const { notReady } = projectMemberOptionsResponseSchema.parse(await response.json());
      expect(notReady).toEqual([
        { consultantId: "profil-k-nonaktif", name: "Nama k-nonaktif", reason: "account_disabled" },
        { consultantId: "profil-k3", name: "Nama k3", reason: "role_missing" },
        { consultantId: "profil-sibuk", name: "Nama sibuk", reason: "unavailable" },
      ]);
      const search = await request(
        "operations",
        "GET",
        "/projects/member-options?role=lead&q=sibuk",
      );
      expect(await search.json()).toMatchObject({
        data: [],
        notReady: [{ reason: "unavailable" }],
      });
      const qa = await request("operations", "GET", "/projects/member-options?role=qa");
      expect(await qa.json()).toMatchObject({ notReady: [] });
    } finally {
      await sql(
        "INSERT INTO user_roles (user_id, role_id, granted_at) VALUES ('k3', 'role-consultant', 0)",
      ).run();
    }
  });

  it("klien dari pengajuan Member: menunggu dinilai, lalu bisa menjadi proyek dengan timnya", async () => {
    const client = await readyClient({ businessName: "Usaha Member", qualification: "needs_data" });
    await env.DB.batch([
      sql(
        `INSERT INTO users (id, realm, email, email_normalized, full_name, created_at, updated_at)
         VALUES ('pemilik', 'member', 'pemilik@contoh.test', 'pemilik@contoh.test', 'Pemilik', 0, 0)`,
      ),
      sql(
        "INSERT INTO members (id, user_id, created_at, updated_at) VALUES ('member-pemilik', 'pemilik', 0, 0)",
      ),
      sql("UPDATE clients SET member_id = 'member-pemilik' WHERE id = ?", client),
    ]);
    const options = async () => {
      const response = await request(
        "operations",
        "GET",
        "/projects/form-options?type=assessment&q=Usaha%20Member",
      );
      return projectFormOptionsResponseSchema.parse(await response.json()).data;
    };
    expect(await options()).toMatchObject({
      clients: [],
      notReady: [{ id: client, hasMember: true, reason: "needs_data" }],
    });
    const body = {
      members: [
        { userId: "k2", role: "consultant" },
        { userId: "qa", role: "qa" },
      ],
    };
    expect((await post("operations", "", projectBody(client, body))).status).toBe(400);

    await updated("operations", client, { qualification: "qualified" });
    expect(await options()).toMatchObject({
      clients: [{ id: client, hasMember: true }],
      notReady: [],
    });
    const { id } = await createProject(client, body);
    expect((await seats(id)).map(({ userId, role }) => [userId, role]).sort()).toEqual([
      ["consultant", "lead"],
      ["k2", "consultant"],
      ["qa", "qa"],
    ]);
  });

  it("menyaring konsultan menurut expertise dan wilayah tugas, bukan domisili", async () => {
    await env.DB.batch([
      ...["keuangan", "sdm"].map((id) =>
        sql(
          `INSERT INTO master_options (id, set_key, code, label, created_at, updated_at)
           VALUES (?, 'expertise', ?, ?, 0, 0)`,
          id,
          id,
          id,
        ),
      ),
      ...[
        ["k2", "keuangan"],
        ["k3", "keuangan"],
        ["k3", "sdm"],
        ["sibuk", "keuangan"],
      ].map(([user, option]) =>
        sql("INSERT INTO consultant_options VALUES (?, ?)", `profil-${user}`, option),
      ),
      // Domisili semuanya di provinsi 32.
      ...[
        ["k2", "31"],
        ["k3", "33"],
        ["sibuk", "31"],
      ].map(([user, province]) =>
        sql("INSERT INTO consultant_service_areas VALUES (?, ?)", `profil-${user}`, province),
      ),
    ]);
    const ask = (query: string, role: Role = "operations") =>
      request(role, "GET", `/projects/member-options?${query}`);
    const found = async (query: string) =>
      ((await (await ask(query)).json()) as { data: { userId: string }[] }).data
        .map(({ userId }) => userId)
        .sort();
    for (const role of ["lead", "consultant"]) {
      // Yang tidak bersedia tetap tidak muncul walau cocok.
      expect(await found(`role=${role}&expertise=keuangan`)).toEqual(["k2", "k3"]);
      expect(await found(`role=${role}&province=31`)).toEqual(["k2"]);
      expect(await found(`role=${role}&province=32`)).toEqual([]);
      expect(await found(`role=${role}&expertise=sdm&province=31`)).toEqual([]);
      expect(await found(`role=${role}&expertise=sdm&province=33&q=k3`)).toEqual(["k3"]);
      expect(await found(`role=${role}&expertise=tidak-ada`)).toEqual([]);
    }
    const [person] = ((await (await ask("role=lead&province=31")).json()) as { data: object[] })
      .data;
    expect(Object.keys(person ?? {}).sort()).toEqual(["name", "origin", "userId"]);
    for (const query of [
      "role=qa&expertise=sdm",
      "role=qa&province=31",
      "role=lead&province=Jabar",
    ])
      expect((await ask(query)).status).toBe(400);
    expect((await ask("role=lead&expertise=sdm", "marketing")).status).toBe(403);
  });
});

describe("mengubah proyek", () => {
  const patch = (id: string, body: Record<string, unknown>, role: Role = "operations") =>
    request(role, "PATCH", `/projects/${id}`, {
      version: 1,
      name: "Nama Baru Rahasia",
      startsOn: null,
      targetEndsOn: null,
      ...body,
    });

  it("menyimpan nama dan tanggal; audit hanya memuat nama kolom", async () => {
    const id = await newProject();
    expect(await saved(await patch(id, { startsOn: "2027-01-01" }))).toBe(2);
    const { audits } = await stateOf(id);
    expect(audits.at(-1)?.metadata_json).toBe('{"fields":["name","startsOn"]}');
  });

  it("versi usang 409, proyek yang tidak ada 404, dan isian salah 400", async () => {
    const id = await newProject();
    await saved(await patch(id, {}));
    const stale = await untouched(id, () => patch(id, {}));
    expect([stale.status, (await errorOf(stale)).code]).toEqual([409, "STALE_VERSION"]);
    expect((await patch("tidak-ada", {})).status).toBe(404);
    for (const body of [
      { startsOn: "2027-02-01", targetEndsOn: "2027-01-01" },
      { code: "CIC-PRJ-2026-0001" },
      { clientId: "x" },
      { name: " " },
    ])
      expect((await untouched(id, () => patch(id, { version: 2, ...body }))).status).toBe(400);
  });

  it("status: ditunda wajib beralasan, kembali berjalan menghapus alasannya, dan akhirnya tertutup", async () => {
    const id = await newProject();
    const to = (version: number, status: string, reason?: string) =>
      post("operations", `/${id}/status`, { version, status, ...(reason && { reason }) });
    expect((await to(1, "completed")).status).toBe(422);
    await saved(await to(1, "running"));
    expect((await to(2, "on_hold")).status).toBe(400);
    await saved(await to(2, "on_hold", "Alasan rahasia"));
    const held = await detail("operations", id);
    expect(held.scope === "all" && held.central.statusReason).toBe("Alasan rahasia");
    await saved(await to(3, "running"));
    const running = await detail("operations", id);
    expect(running.scope === "all" && running.central.statusReason).toBeNull();
    await saved(await to(4, "completed"));
    expect(JSON.stringify((await stateOf(id)).audits)).not.toContain("Alasan rahasia");

    const closed = [
      () => to(5, "running"),
      () => patch(id, { version: 5 }),
      () => post("operations", `/${id}/members`, { version: 5, userId: "k2", role: "consultant" }),
      () => post("operations", `/${id}/lead`, { version: 5, userId: "k2", previousLead: "leave" }),
    ];
    for (const attempt of closed) expect((await untouched(id, attempt)).status).toBe(422);
    expect(await detail("operations", id)).toMatchObject({ manage: { nextStatuses: [] } });
  });

  it("ditutup orang lain tepat sebelum disimpan: alasannya proyek sudah ditutup", async () => {
    const id = await newProject();
    const response = await requestRacing(
      sql(
        "UPDATE projects SET status = 'cancelled', status_reason = 'x', closed_at = 1, version = 2 WHERE id = ?",
        id,
      ),
      "POST",
      `/projects/${id}/status`,
      { version: 1, status: "running" },
    );
    expect(response.status).toBe(422);
  });
});

describe("anggota dan ketua", () => {
  const add = (id: string, version: number, userId: string, role = "consultant") =>
    post("operations", `/${id}/members`, { version, userId, role });
  const remove = (id: string, member: string, version: number) =>
    post("operations", `/${id}/members/${member}/remove`, { version });
  const lead = (id: string, version: number, userId: string, previousLead = "leave") =>
    post("operations", `/${id}/lead`, { version, userId, previousLead });

  it("menambah dan mengeluarkan; riwayatnya tersimpan dan bisa masuk lagi", async () => {
    const id = await newProject();
    await saved(await add(id, 1, "k2"));
    expect((await add(id, 2, "k2")).status).toBe(400);
    await saved(await remove(id, await memberId(id, "k2"), 2));
    await saved(await add(id, 3, "k2"));
    const all = await rowsOf(
      "SELECT 1 FROM project_members WHERE project_id = ? AND user_id = 'k2'",
      id,
    );
    expect(all).toHaveLength(2);
  });

  it("yang tidak memenuhi syarat dan anggota proyek lain ditolak", async () => {
    const id = await newProject();
    expect((await untouched(id, () => add(id, 1, "sibuk"))).status).toBe(400);
    expect((await untouched(id, () => add(id, 1, "k2", "qa"))).status).toBe(400);
    expect((await untouched(id, () => add(id, 1, "k2", "lead"))).status).toBe(400);
    const other = await newProject({ members: [{ userId: "k2", role: "consultant" }] });
    const foreign = await memberId(other, "k2");
    expect((await untouched(other, () => remove(id, foreign, 1))).status).toBe(404);
  });

  it("anggota yang menjadi tidak bersedia tetap tampil dan tetap bekerja (P2)", async () => {
    const id = await newProject({ members: [{ userId: "k3", role: "consultant" }] });
    await sql("UPDATE consultants SET is_available = 0 WHERE user_id = 'k3'").run();
    expect((await detail("operations", id)).members.map(({ name }) => name)).toContain("Nama k3");
    // Tetapi tidak bisa dipilih menjadi ketua.
    expect((await untouched(id, () => lead(id, 1, "k3"))).status).toBe(400);
    await sql("UPDATE consultants SET is_available = 1 WHERE user_id = 'k3'").run();
  });

  it("ketua tidak bisa dikeluarkan, hanya diganti (P11)", async () => {
    const id = await newProject();
    const response = await untouched(id, async () =>
      remove(id, await memberId(id, "consultant"), 1),
    );
    expect(response.status).toBe(422);
    expect(await leads(id)).toEqual(["consultant"]);
  });

  it("mengganti ketua: yang lama keluar atau menjadi konsultan, anggota bisa dinaikkan", async () => {
    const id = await newProject({ members: [{ userId: "k2", role: "consultant" }] });
    await saved(await lead(id, 1, "k2", "consultant"));
    expect((await seats(id)).map(({ userId, role }) => [userId, role])).toEqual([
      ["consultant", "consultant"],
      ["k2", "lead"],
    ]);
    expect((await lead(id, 2, "k2")).status).toBe(400);
    await saved(await lead(id, 2, "k3"));
    expect((await seats(id)).map(({ userId, role }) => [userId, role])).toEqual([
      ["consultant", "consultant"],
      ["k3", "lead"],
    ]);
  });

  it("ketua lama yang tidak lagi bersedia boleh tetap menjadi konsultan", async () => {
    const id = await newProject({ leadUserId: "k3" });
    await sql("UPDATE consultants SET is_available = 0 WHERE user_id = 'k3'").run();
    await saved(await lead(id, 1, "k2", "consultant"));
    await sql("UPDATE consultants SET is_available = 1 WHERE user_id = 'k3'").run();
    expect(await leads(id)).toEqual(["k2"]);
  });

  describe.each([
    [
      "akunnya nonaktif",
      "UPDATE users SET status = 'disabled' WHERE id = 'k3'",
      "UPDATE users SET status = 'active' WHERE id = 'k3'",
    ],
    [
      "profilnya terarsip",
      "UPDATE consultants SET archived_at = 1 WHERE user_id = 'k3'",
      "UPDATE consultants SET archived_at = NULL WHERE user_id = 'k3'",
    ],
    [
      "peran Konsultannya dicabut",
      "DELETE FROM user_roles WHERE user_id = 'k3'",
      "INSERT INTO user_roles (user_id, role_id, granted_at) VALUES ('k3', 'role-consultant', 0)",
    ],
  ])("ketua lama yang %s", (_, revoke, restore) => {
    afterEach(async () => {
      await sql(restore).run();
    });

    it("tidak bisa tetap di proyek, tetapi bisa diganti dan keluar", async () => {
      const id = await newProject({ leadUserId: "k3" });
      await sql(revoke).run();
      const response = await untouched(id, () => lead(id, 1, "k2", "consultant"));
      expect(response.status).toBe(400);
      expect(Object.keys((await errorOf(response)).fields ?? {})).toEqual(["previousLead"]);
      await saved(await lead(id, 1, "k2", "leave"));
      expect((await seats(id)).map(({ userId }) => userId)).toEqual(["k2"]);
      // Juga tidak bisa masuk lagi lewat pintu lain.
      expect((await add(id, 2, "k3")).status).toBe(400);
    });

    it("tepat sebelum disimpan: ditolak dan ketuanya tetap", async () => {
      const id = await newProject({ leadUserId: "k3" });
      const response = await untouched(id, async () =>
        requestRacing(
          sql(revoke),
          "POST",
          `/projects/${id}/lead`,
          { version: 1, userId: "k2", previousLead: "consultant" },
          { size: 9 },
        ),
      );
      expect(response.status).toBe(400);
      expect(await leads(id)).toEqual(["k3"]);
    });
  });

  it("dua penggantian bersamaan: satu berhasil, satu 409, dan ketuanya satu (P11)", async () => {
    const id = await newProject();
    const results = await Promise.all([lead(id, 1, "k2"), lead(id, 1, "k3")]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await leads(id)).toHaveLength(1);
  });

  // Versi, penjaga, ketua lama, penjaga, ketua baru, penjaga jumlah, lalu audit.
  it("calon yang menjadi tidak bersedia di tengah penggantian: ketua lama tetap (P10, P11)", async () => {
    const id = await newProject();
    const response = await untouched(id, async () =>
      requestRacing(
        sql("UPDATE consultants SET is_available = 0 WHERE user_id = 'k3'"),
        "POST",
        `/projects/${id}/lead`,
        { version: 1, userId: "k3", previousLead: "leave" },
        { size: 7 },
      ),
    );
    await sql("UPDATE consultants SET is_available = 1 WHERE user_id = 'k3'").run();
    expect(response.status).toBe(400);
    expect(await leads(id)).toEqual(["consultant"]);
  });

  it.each([1, 3, 5, 6])(
    "gagal di langkah ke-%i penggantian tidak menyisakan apa pun",
    async (position) => {
      const id = await newProject();
      const response = await untouched(id, async () =>
        requestRacing(
          env.DB.prepare("SELECT json('rusak')"),
          "POST",
          `/projects/${id}/lead`,
          { version: 1, userId: "k2", previousLead: "consultant" },
          { size: 9, position },
        ),
      );
      expect(response.status).toBe(409);
      expect(await leads(id)).toEqual(["consultant"]);
    },
  );
});
