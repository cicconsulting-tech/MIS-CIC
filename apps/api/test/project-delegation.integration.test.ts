import { env } from "cloudflare:workers";
import type { DelegableGroup } from "@cic/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { D1ClientAccess } from "../src/modules/client-access/infrastructure/d1-client-access";
import { errorOf, move, type Role, request, requestRacing, setArchived } from "./client-api";
import {
  createProject,
  detail,
  list,
  newProject,
  post,
  prepareProjects,
  readyClient,
  rowsOf,
  saved,
  seats,
  sql,
  untouched as untouchedProject,
} from "./project-api";

beforeEach(prepareProjects);

const REASON = "Alasan sangat rahasia";
const access = async (project: string, user = "consultant") =>
  (await new D1ClientAccess(env.DB).find(project, user, Date.now()))?.groups.toSorted() ?? null;
const seatOf = async (project: string, user = "consultant") =>
  String((await seats(project)).find(({ userId }) => userId === user)?.id);
const versionOf = async (project: string) =>
  Number((await rowsOf("SELECT version FROM projects WHERE id = ?", project))[0]?.version);
type Body = { version?: number; groups?: string[]; reason?: string; clientId?: string };
const set = async (
  project: string,
  body: Body = {},
  { user = "consultant", role = "operations" as Role | null, member = "" } = {},
) =>
  request(
    role,
    "PUT",
    `/projects/${project}/members/${member || (await seatOf(project, user))}/delegation`,
    { version: await versionOf(project), groups: ["business"], reason: REASON, ...body },
  );
const rows = (project: string) =>
  rowsOf("SELECT * FROM client_delegations WHERE project_id = ? ORDER BY rowid", project);
const untouched = async (project: string, attempt: () => Promise<Response>) => {
  const before = await rows(project);
  const response = await untouchedProject(project, attempt);
  expect(await rows(project)).toEqual(before);
  return response;
};
/** Proyek dengan ketua `consultant` yang sudah mendapat akses. */
const delegated = async (groups: DelegableGroup[] = ["identity", "business"]) => {
  const client = await readyClient();
  const { id } = await createProject(client);
  await saved(await set(id, { groups }));
  expect(await access(id)).toEqual(groups.toSorted());
  return { id, client };
};

describe("memberi, mengubah, dan mencabut", () => {
  it("bawaannya tertutup, juga untuk ketua; hanya kelompok yang dipilih yang terbuka (P13)", async () => {
    const id = await newProject({ members: [{ userId: "k2", role: "consultant" }] });
    expect([await access(id), await access(id, "k2")]).toEqual([null, null]);
    await saved(await set(id, { groups: ["staffing", "business"] }));
    expect(await access(id)).toEqual(["business", "staffing"]);
    expect(await access(id, "k2")).toBeNull();
    // Proyek lain dengan ketua yang sama tidak ikut terbuka.
    expect(await access(await newProject())).toBeNull();
  });

  it("mengubah mengganti seluruhnya; riwayat dan alasannya tersimpan di delegasi", async () => {
    const { id } = await delegated();
    await saved(await set(id, { groups: ["performance"], reason: "Alasan kedua" }));
    expect(await access(id)).toEqual(["performance"]);
    await saved(await set(id, { groups: [], reason: "Alasan ketiga" }));
    expect(await access(id)).toBeNull();
    expect(
      (await rows(id)).map(({ grant_reason, revoke_reason, revoked_by }) => [
        grant_reason,
        revoke_reason,
        revoked_by,
      ]),
    ).toEqual([
      [REASON, "Alasan kedua", "operations"],
      ["Alasan kedua", "Alasan ketiga", "operations"],
    ]);
  });

  it.each([
    [{ groups: ["financial"] }, 400],
    [{ groups: ["business", "business"] }, 400],
    [{ reason: " " }, 400],
    [{ version: 99 }, 409],
    [{ clientId: "x" }, 400],
  ])("%o ditolak tanpa sisa", async (body, status) => {
    const id = await newProject();
    expect((await untouched(id, () => set(id, body))).status).toBe(status);
  });

  it("isian yang tidak mengubah apa pun ditolak di isiannya", async () => {
    const { id } = await delegated(["business"]);
    const same = await untouched(id, () => set(id, { groups: ["business"] }));
    expect(Object.keys((await errorOf(same)).fields ?? {})).toEqual(["groups"]);
    const empty = await newProject();
    expect((await untouched(empty, () => set(empty, { groups: [] }))).status).toBe(400);
  });

  it("QA, anggota proyek lain, dan yang sudah keluar ditolak (P15)", async () => {
    const id = await newProject({
      members: [
        { userId: "qa", role: "qa" },
        { userId: "k2", role: "consultant" },
      ],
    });
    expect((await untouched(id, () => set(id, {}, { user: "qa" }))).status).toBe(422);
    const foreign = await seatOf(await newProject());
    expect((await untouched(id, () => set(id, {}, { member: foreign }))).status).toBe(404);
    const left = await seatOf(id, "k2");
    await saved(await post("operations", `/${id}/members/${left}/remove`, { version: 1 }));
    expect((await untouched(id, () => set(id, {}, { member: left }))).status).toBe(404);
  });

  it.each(["management", "qa", "marketing", "consultant"] as Role[])(
    "%s tidak bisa memberi akses, juga untuk dirinya sendiri",
    async (role) => {
      const id = await newProject();
      expect((await untouched(id, () => set(id, {}, { role }))).status).toBe(403);
    },
  );

  it("tanpa login 401; pembuka layar yang hilang atau berbeda 409, tanpa menulis", async () => {
    const id = await newProject();
    expect((await untouched(id, () => set(id, {}, { role: null }))).status).toBe(401);
    const path = `/projects/${id}/members/${await seatOf(id)}/delegation`;
    const body = { version: 1, groups: ["business"], reason: REASON };
    for (const sender of ["", "super-admin"]) {
      const response = await untouched(id, async () =>
        request("operations", "PUT", path, body, { "X-Expected-Actor": sender }),
      );
      expect((await errorOf(response)).code).toBe("ACTOR_MISMATCH");
    }
  });

  it("dua perubahan bersamaan: satu 200, satu 409, satu delegasi aktif (P16)", async () => {
    const id = await newProject();
    const results = await Promise.all([
      set(id, { version: 1, groups: ["business"] }),
      set(id, { version: 1, groups: ["identity"] }),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect((await rows(id)).filter(({ revoked_at }) => revoked_at === null)).toHaveLength(1);
  });

  // Yang mendahului: permintaan yang sama persis, disimpan penuh di titik yang ditentukan.
  it.each([
    ["memberi", "sebelum kelompoknya dibaca", ["business"], 2],
    ["memberi", "tepat sebelum disimpan", ["business"], 6],
    ["mencabut", "sebelum kelompoknya dibaca", [], 2],
    ["mencabut", "tepat sebelum disimpan", [], 5],
  ])("dua permintaan %s yang sama persis, didahului %s: 409, bukan 400 (P16)", async (...args) => {
    const [, , groups, size] = args;
    const id = groups.length > 0 ? await newProject() : (await delegated()).id;
    const body = { version: await versionOf(id), groups, reason: REASON };
    const path = `/projects/${id}/members/${await seatOf(id)}/delegation`;
    let first: Response | undefined;
    // Dua batch berukuran 2: keadaan proyek, lalu kelompoknya. Yang disela yang kedua.
    let skipped = size === 2 ? 1 : 0;
    const rival = {
      run: async () => {
        if (skipped-- > 0) return;
        first ??= await set(id, body);
      },
    } as unknown as D1PreparedStatement;
    const second = await requestRacing(rival, "PUT", path, body, { size });
    expect(first?.status).toBe(200);
    expect([second.status, (await errorOf(second)).code]).toEqual([409, "STALE_VERSION"]);
    expect(await access(id)).toEqual(groups.length > 0 ? groups : null);
    expect(await rows(id)).toHaveLength(1);
    expect(
      await rowsOf(
        "SELECT 1 FROM audit_logs WHERE entity_id = ? AND action = 'project.delegation-changed'",
        id,
      ),
    ).toHaveLength(groups.length > 0 ? 1 : 2);
  });
});

/** Setiap kejadian beserta pemulihannya, lewat API yang dipakai pengguna. */
const patchUser = async (body: object) => {
  const [user] = await rowsOf("SELECT version FROM users WHERE id = 'consultant'");
  const response = await request("super-admin", "PATCH", "/admin/users/consultant", {
    name: "Nama consultant",
    roleIds: ["role-consultant"],
    status: "active",
    version: user?.version,
    ...body,
  });
  expect(response.status, await response.clone().text()).toBe(200);
};
const profile = async (action: "archive" | "restore") => {
  const [row] = await rowsOf("SELECT version FROM consultants WHERE user_id = 'consultant'");
  const response = await request("operations", "POST", `/consultants/profil-consultant/${action}`, {
    version: row?.version,
  });
  expect(response.status, await response.clone().text()).toBe(200);
};
const clientVersion = async (id: string) =>
  Number((await rowsOf("SELECT version FROM clients WHERE id = ?", id))[0]?.version);
const archive = async (id: string, action: "archive" | "restore") =>
  expect((await setArchived("operations", id, action, await clientVersion(id))).status).toBe(200);

describe("akses berhenti seketika dan tidak hidup lagi sendiri (P13, P14)", () => {
  // Menonaktifkan akun juga mengakhiri sesinya; test berikutnya memakai sesi yang sama.
  afterEach(async () => {
    await sql("UPDATE sessions SET revoked_at = NULL WHERE user_id = 'consultant'").run();
  });

  type Case = [string, (client: string) => Promise<unknown>, (client: string) => Promise<unknown>];
  const cases: Case[] = [
    ["klien diarsipkan", (c) => archive(c, "archive"), (c) => archive(c, "restore")],
    [
      "klien tidak lanjut",
      (c) => move(c, "stage-lead-in", "stage-lost", "Alasan"),
      (c) => move(c, "stage-lost", "stage-lead-in", "Alasan"),
    ],
    [
      "akun dinonaktifkan",
      () => patchUser({ status: "disabled" }),
      () => patchUser({ status: "active" }),
    ],
    ["profil konsultan diarsipkan", () => profile("archive"), () => profile("restore")],
    [
      "peran Konsultan dicabut",
      () => patchUser({ roleIds: ["role-marketing"] }),
      () => patchUser({}),
    ],
  ];
  it.each(cases)("%s", async (_, end, restore) => {
    const { id, client } = await delegated();
    await end(client);
    expect(await access(id)).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 2));
    await restore(client);
    expect(await access(id)).toBeNull();
    expect((await rows(id)).every(({ revoked_at }) => revoked_at !== null)).toBe(true);
    // Diberikan ulang dengan sengaja tetap bisa.
    await saved(await set(id));
    expect(await access(id)).toEqual(["business"]);
  });

  it("menyimpan pengguna tanpa mencabut perannya tidak menghentikan apa pun", async () => {
    const { id } = await delegated();
    await patchUser({ name: "Nama Baru" });
    await patchUser({ roleIds: ["role-consultant", "role-marketing"] });
    expect(await access(id)).toEqual(["business", "identity"]);
    await patchUser({});
  });

  it("peran dicabut dan dikembalikan pada milidetik yang sama: tetap mati, orang lain utuh (P14)", async () => {
    const { id } = await delegated();
    const other = await newProject({ members: [{ userId: "k2", role: "consultant" }] });
    await saved(await set(other));
    await saved(await set(other, {}, { user: "k2" }));
    const at = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(at);
    try {
      await patchUser({ roleIds: ["role-marketing"] });
      const ended = [...(await rows(id)), ...(await rows(other))].map((row) => [
        row.user_id,
        row.revoked_at,
        row.revoked_by,
      ]);
      expect(ended).toEqual([
        ["consultant", at, null],
        ["consultant", at, null],
        ["k2", null, null],
      ]);
      await patchUser({});
    } finally {
      clock.mockRestore();
    }
    expect([await access(id), await access(other)]).toEqual([null, null]);
    expect(await access(other, "k2")).toEqual(["business"]);
    await saved(await set(id));
    expect(await access(id)).toEqual(["business"]);
  });

  it("penyimpanan pengguna yang batal di akhir mengembalikan peran dan delegasinya", async () => {
    const { id } = await delegated();
    const state = async () => [
      await rows(id),
      await rowsOf("SELECT * FROM users WHERE id = 'consultant'"),
      await rowsOf("SELECT * FROM user_roles WHERE user_id = 'consultant'"),
    ];
    const before = await state();
    await sql(
      `CREATE TRIGGER uji_audit_gagal BEFORE INSERT ON audit_logs WHEN NEW.action = 'user.updated'
       BEGIN SELECT RAISE(ABORT, 'uji'); END`,
    ).run();
    try {
      const response = await request("super-admin", "PATCH", "/admin/users/consultant", {
        name: "Nama consultant",
        roleIds: ["role-marketing"],
        status: "active",
        version: before[1]?.[0]?.version,
      });
      expect(response.status).toBe(500);
    } finally {
      await sql("DROP TRIGGER uji_audit_gagal").run();
    }
    expect(await state()).toEqual(before);
    expect(await access(id)).toEqual(["business", "identity"]);
  });

  it("keluar lalu masuk lagi, dan ganti ketua: tanpa akses", async () => {
    const id = await newProject({ members: [{ userId: "k2", role: "consultant" }] });
    await saved(await set(id, {}, { user: "k2" }));
    const remove = `/${id}/members/${await seatOf(id, "k2")}/remove`;
    await saved(await post("operations", remove, { version: await versionOf(id) }));
    expect(await access(id, "k2")).toBeNull();
    const add = { version: await versionOf(id), userId: "k2", role: "consultant" };
    await saved(await post("operations", `/${id}/members`, add));
    expect(await access(id, "k2")).toBeNull();
    await saved(await set(id));
    const lead = { version: await versionOf(id), userId: "k3", previousLead: "consultant" };
    await saved(await post("operations", `/${id}/lead`, lead));
    expect([await access(id), await access(id, "k3")]).toEqual([null, null]);
  });

  it("proyek ditutup: akses mati, dan delegasi baru 422", async () => {
    const { id } = await delegated();
    const close = { version: await versionOf(id), status: "cancelled", reason: "Alasan" };
    await saved(await post("operations", `/${id}/status`, close));
    expect(await access(id)).toBeNull();
    expect((await untouched(id, () => set(id))).status).toBe(422);
  });

  it("klien berhenti: memberi ditolak 422, dan proyeknya tetap terbuka", async () => {
    const client = await readyClient();
    const { id } = await createProject(client);
    await archive(client, "archive");
    expect((await untouched(id, () => set(id))).status).toBe(422);
    expect((await detail("operations", id)).status).toBe("preparation");
  });

  it("tidak bersedia tidak menghentikan pekerjaan yang berjalan (BR-06)", async () => {
    const { id } = await delegated();
    await sql("UPDATE consultants SET is_available = 0 WHERE user_id = 'consultant'").run();
    expect(await access(id)).toEqual(["business", "identity"]);
    await sql("UPDATE consultants SET is_available = 1 WHERE user_id = 'consultant'").run();
  });
});

describe("berubah tepat sebelum disimpan (P15)", () => {
  afterEach(async () => {
    await env.DB.batch([
      sql("UPDATE users SET status = 'active' WHERE id = 'consultant'"),
      sql("UPDATE consultants SET archived_at = NULL WHERE user_id = 'consultant'"),
      sql(
        "INSERT INTO user_roles (user_id, role_id, granted_at) VALUES ('consultant', 'role-consultant', 0) ON CONFLICT DO NOTHING",
      ),
    ]);
  });
  it.each([
    ["klien diarsipkan", "UPDATE clients SET archived_at = 1 WHERE id = ?1"],
    [
      "akun dinonaktifkan",
      "UPDATE users SET status = 'disabled' WHERE id = 'consultant' AND ?1 = ?1",
    ],
    [
      "profil diarsipkan",
      "UPDATE consultants SET archived_at = 1 WHERE user_id = 'consultant' AND ?1 = ?1",
    ],
    [
      "peran dicabut",
      "DELETE FROM user_roles WHERE user_id = 'consultant' AND role_id = 'role-consultant' AND ?1 = ?1",
    ],
  ])("%s: 422 dan tidak menyisakan apa pun", async (_, rival) => {
    const client = await readyClient();
    const { id } = await createProject(client);
    const path = `/projects/${id}/members/${await seatOf(id)}/delegation`;
    const response = await untouched(id, async () =>
      requestRacing(
        sql(rival, client),
        "PUT",
        path,
        { version: 1, groups: ["business"], reason: REASON },
        // Versi, penjaga, delegasi, penjaga, kelompok, lalu audit.
        { size: 6 },
      ),
    );
    expect(response.status).toBe(422);
  });

  it("rincian tidak menampilkan delegasi yang sudah tidak bisa dipakai", async () => {
    const { id } = await delegated();
    // Langsung di database, jadi barisnya belum dicabut walau aksesnya sudah tertutup.
    await sql("DELETE FROM user_roles WHERE user_id = 'consultant'").run();
    expect(await access(id)).toBeNull();
    expect((await rows(id))[0]?.revoked_at).toBeNull();
    const seen = await detail("operations", id);
    expect(seen.members[0]).toMatchObject({ delegation: null });
  });

  it("delegasi lama yang mati di tengah perubahan tidak diganti diam-diam", async () => {
    const { id, client } = await delegated(["business"]);
    const path = `/projects/${id}/members/${await seatOf(id)}/delegation`;
    const response = await requestRacing(
      sql("UPDATE clients SET archived_at = 1 WHERE id = ?", client),
      "PUT",
      path,
      { version: await versionOf(id), groups: ["identity"], reason: REASON },
      { size: 8 },
    );
    expect(response.status).toBe(422);
    expect(await access(id)).toBeNull();
    expect(await rows(id)).toHaveLength(1);
  });
});

describe("tidak bocor (P17)", () => {
  it("hanya pemberi delegasi yang melihatnya, dan hanya di rincian", async () => {
    const { id } = await delegated();
    const [lead] = (await detail("operations", id)).members;
    expect(lead).toMatchObject({
      delegation: { groups: ["identity", "business"], reason: REASON },
    });
    for (const role of ["management", "marketing", "consultant"] as Role[]) {
      const text = JSON.stringify(await detail(role, id));
      expect(text).not.toMatch(/delegation|sangat rahasia|memberId/);
    }
    for (const role of ["operations", "marketing", "consultant"] as Role[])
      expect(JSON.stringify(await list(role, "?pageSize=50"))).not.toMatch(/delegation|rahasia/);
    expect((await list("operations", `?q=${encodeURIComponent(REASON)}`)).meta.total).toBe(0);
  });

  it("delegasi tidak membuka daftar, rincian, atau papan klien", async () => {
    const { client } = await delegated();
    for (const [method, path] of [
      ["GET", `/clients/${client}`],
      ["POST", "/clients/search"],
      ["GET", "/crm/board"],
    ] as const)
      expect(
        (await request("consultant", method, path, method === "POST" ? {} : undefined)).status,
      ).toBe(403);
  });

  it("audit memuat penerima dan kelompoknya saja; catatan server tidak memuat alasan", async () => {
    const logs = [vi.spyOn(console, "info"), vi.spyOn(console, "warn"), vi.spyOn(console, "error")];
    const { id } = await delegated(["business"]);
    await set(id, { version: 99 });
    await set(id, { groups: ["financial"] });
    const written = JSON.stringify(logs.flatMap((log) => log.mock.calls));
    for (const log of logs) log.mockRestore();
    expect(written).toContain("/delegation");
    expect(written).not.toContain("rahasia");
    const audits = await rowsOf(
      "SELECT actor_user_id, metadata_json FROM audit_logs WHERE entity_id = ? AND action = 'project.delegation-changed'",
      id,
    );
    expect(audits).toEqual([
      {
        actor_user_id: "operations",
        metadata_json: '{"userId":"consultant","from":[],"to":["business"]}',
      },
    ]);
  });
});

describe("aturan di database", () => {
  it("penerima yang tidak sah, QA, dan klien berhenti ditolak tanpa lewat aplikasi (P15)", async () => {
    const insert = (project: string, client: string, user: string) =>
      sql(
        `INSERT INTO client_delegations
           (id, client_id, user_id, project_id, grant_reason, granted_by, granted_at)
         VALUES (?, ?, ?, ?, 'Alasan', 'operations', 1)`,
        crypto.randomUUID(),
        client,
        user,
        project,
      ).run();
    const client = await readyClient();
    const { id } = await createProject(client, { members: [{ userId: "qa", role: "qa" }] });
    await expect(insert(id, client, "qa")).rejects.toThrow(/recipient_not_allowed/);
    await archive(client, "archive");
    await expect(insert(id, client, "consultant")).rejects.toThrow(/recipient_not_allowed/);
  });

  it("pemeriksaan akses membaca lewat index", async () => {
    const { id } = await delegated();
    let read = 0;
    const db = new Proxy(env.DB, {
      get: (target, name) =>
        name === "prepare"
          ? (text: string) => ({
              bind: (...values: unknown[]) => ({
                all: async () => {
                  const result = await target
                    .prepare(text)
                    .bind(...values)
                    .all();
                  read += result.meta.rows_read ?? 0;
                  return result;
                },
              }),
            })
          : Reflect.get(target, name),
    });
    await new D1ClientAccess(db).find(id, "consultant", Date.now());
    expect(read).toBeGreaterThan(0);
    expect(read).toBeLessThan(25);
  });
});
