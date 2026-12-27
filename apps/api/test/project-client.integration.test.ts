import { env } from "cloudflare:workers";
import { type DelegableGroup, delegatedClientResponseSchema } from "@cic/contracts";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { D1ClientAccess } from "../src/modules/client-access/infrastructure/d1-client-access";
import { errorOf, FULL, type Role, request, setArchived } from "./client-api";
import {
  createProject,
  detail,
  newProject,
  post,
  prepareProjects,
  readyClient,
  rowsOf,
  saved,
  seats,
  sql,
} from "./project-api";

beforeEach(prepareProjects);
// Menonaktifkan akun juga mengakhiri sesinya; test berikutnya memakai akun dan sesi yang sama.
afterEach(async () => {
  await env.DB.batch([
    sql("UPDATE users SET status = 'active' WHERE id = 'consultant'"),
    sql("UPDATE sessions SET revoked_at = NULL WHERE user_id = 'consultant'"),
    sql("UPDATE consultants SET archived_at = NULL WHERE user_id = 'consultant'"),
    sql(
      "INSERT INTO user_roles (user_id, role_id, granted_at) VALUES ('consultant', 'role-consultant', 0) ON CONFLICT DO NOTHING",
    ),
  ]);
});

const ALL: DelegableGroup[] = ["identity", "business", "staffing", "operations", "performance"];
const open = (project: string, role: Role | null = "consultant", headers = {}) =>
  request(role, "GET", `/projects/${project}/client`, undefined, headers);
const versionOf = async (project: string) =>
  Number((await rowsOf("SELECT version FROM projects WHERE id = ?", project))[0]?.version);
const share = async (project: string, groups: DelegableGroup[], user = "consultant") => {
  const seat = (await seats(project)).find(({ userId }) => userId === user);
  await saved(
    await request("operations", "PUT", `/projects/${project}/members/${seat?.id}/delegation`, {
      version: await versionOf(project),
      groups,
      reason: "Alasan contoh",
    }),
  );
};
const shared = async (groups: DelegableGroup[] = ["business"]) => {
  const client = await readyClient(FULL);
  const { id } = await createProject(client);
  await share(id, groups);
  return { id, client };
};
const opened = async (project: string) => {
  const response = await open(project);
  expect(response.status, await response.clone().text()).toBe(200);
  return delegatedClientResponseSchema.parse(await response.json()).data.groups;
};
const audits = async (client: string) =>
  (
    await rowsOf(
      "SELECT actor_user_id, metadata_json FROM audit_logs WHERE entity_id = ? AND action = 'client.data-opened' ORDER BY id",
      client,
    )
  ).map(({ actor_user_id, metadata_json }) => ({
    actor: actor_user_id,
    ...(JSON.parse(String(metadata_json)) as { projectId: string; group: string }),
  }));
const days = (project: string) =>
  rowsOf("SELECT field_group FROM client_access_days WHERE project_id = ?", project);

describe("membuka data klien yang didelegasikan (P3)", () => {
  it.each(ALL)("kelompok %s saja yang terbuka", async (group) => {
    const { id } = await shared([group]);
    expect(Object.keys(await opened(id))).toEqual([group]);
  });

  it("semua kelompok pun tidak memuat keuangan, nama usaha, ID, atau kode klien", async () => {
    const { id, client } = await shared(ALL);
    const response = await open(id);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    const text = await response.text();
    expect(Object.keys(JSON.parse(text).data)).toEqual(["groups"]);
    expect(Object.keys(JSON.parse(text).data.groups).toSorted()).toEqual(ALL.toSorted());
    expect(text).toContain("Pemilik Rahasia");
    expect(text).not.toMatch(
      /revenue|capital|financial|businessName|Usaha Contoh|CIC-C-|Pra-assessment|sector|lostReason/i,
    );
    expect(text).not.toContain(client);
  });

  it("ketua tanpa delegasi, anggota lain, dan bukan anggota dijawab sama dengan yang tidak ada", async () => {
    const lead = await newProject();
    const foreign = await newProject({ leadUserId: "k2" });
    await share(foreign, ["identity"], "k2");
    const answers = [];
    for (const id of [lead, foreign, "tidak-ada"]) {
      const response = await open(id);
      const { message, code } = await errorOf(response);
      answers.push([response.status, code, message]);
    }
    expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(1);
    expect(answers[0]?.[0]).toBe(404);
  });

  it.each(["super-admin", "operations", "management", "qa", "marketing"] as Role[])(
    "%s tidak membuka lewat jalan ini tanpa delegasi miliknya",
    async (role) => {
      const { id, client } = await shared();
      expect((await open(id, role)).status).toBe(404);
      expect(await audits(client)).toEqual([]);
    },
  );

  it("tanpa login 401; pembuka layar yang hilang atau berbeda 409, tanpa mencatat", async () => {
    const { id } = await shared();
    expect((await open(id, null)).status).toBe(401);
    for (const sender of ["", "k2"])
      expect((await open(id, "consultant", { "X-Expected-Actor": sender })).status).toBe(409);
    expect(await days(id)).toEqual([]);
  });

  it("delegasi di satu proyek tidak membuka proyek lain untuk klien yang sama", async () => {
    const { client } = await shared();
    const other = await createProject(client);
    expect((await open(other.id)).status).toBe(404);
  });
});

describe("berhenti pada permintaan berikutnya (P4)", () => {
  type Case = [string, number, (id: string, client: string) => Promise<unknown>];
  const cases: Case[] = [
    ["delegasi dicabut", 404, (id) => share(id, [])],
    [
      "proyek ditutup",
      404,
      async (id) =>
        saved(
          await post("operations", `/${id}/status`, {
            version: await versionOf(id),
            status: "cancelled",
            reason: "Alasan",
          }),
        ),
    ],
    [
      "tidak lagi anggota",
      404,
      async (id) =>
        saved(
          await post("operations", `/${id}/lead`, {
            version: await versionOf(id),
            userId: "k2",
            previousLead: "leave",
          }),
        ),
    ],
    [
      "ketua yang diganti dan tetap sebagai konsultan",
      404,
      async (id) =>
        saved(
          await post("operations", `/${id}/lead`, {
            version: await versionOf(id),
            userId: "k2",
            previousLead: "consultant",
          }),
        ),
    ],
    [
      "klien diarsipkan",
      404,
      async (_, client) =>
        expect((await setArchived("operations", client, "archive")).status).toBe(200),
    ],
    [
      "profil konsultan diarsipkan",
      404,
      () => sql("UPDATE consultants SET archived_at = 1 WHERE user_id = 'consultant'").run(),
    ],
    [
      "peran Konsultan dicabut",
      403,
      () => sql("DELETE FROM user_roles WHERE user_id = 'consultant'").run(),
    ],
    [
      "akun dinonaktifkan",
      401,
      () => sql("UPDATE users SET status = 'disabled' WHERE id = 'consultant'").run(),
    ],
  ];
  it.each(cases)("%s: %i", async (_, status, end) => {
    const { id, client } = await shared();
    await opened(id);
    await end(id, client);
    expect((await open(id)).status).toBe(status);
  });

  it("proyek yang ditutup tetap bisa dibaca, tanpa data kliennya", async () => {
    const { id } = await shared();
    const close = { version: await versionOf(id), status: "cancelled", reason: "Alasan" };
    await saved(await post("operations", `/${id}/status`, close));
    expect((await detail("consultant", id)).status).toBe("cancelled");
  });

  it("dicabut di antara pemeriksaan dan pembacaan: tidak terbaca dan tidak tercatat", async () => {
    const { id, client } = await shared(["identity"]);
    const access = new D1ClientAccess(env.DB);
    const found = await access.find(id, "consultant", Date.now());
    if (!found) throw new Error("Seharusnya punya akses.");
    await share(id, ["operations"]);
    const opening = { userId: "consultant", at: Date.now(), day: "2026-12-27" };
    expect(await access.open(found, opening)).toBeNull();
    // Delegasi milik orang lain juga tidak bisa dipakai.
    const current = await access.find(id, "consultant", Date.now());
    if (!current) throw new Error("Seharusnya punya akses.");
    expect(await access.open(current, { ...opening, userId: "k2" })).toBeNull();
    expect(await audits(client)).toEqual([]);
  });
});

describe("catatan pembukaan (P8, Q-52)", () => {
  it("sekali per hari untuk setiap kelompok, juga saat bersamaan, tanpa isi datanya", async () => {
    const { id, client } = await shared(["identity", "business"]);
    await Promise.all(Array.from({ length: 5 }, () => opened(id)));
    const written = await audits(client);
    expect(written.toSorted((a, b) => a.group.localeCompare(b.group))).toEqual([
      { actor: "consultant", projectId: id, group: "business" },
      { actor: "consultant", projectId: id, group: "identity" },
    ]);
    expect(await days(id)).toHaveLength(2);
  });

  it("kelompok yang ditambahkan kemudian dicatat sendiri, dan hari berikutnya dicatat lagi", async () => {
    const { id, client } = await shared(["business"]);
    await opened(id);
    await share(id, ["business", "staffing"]);
    await opened(id);
    expect((await audits(client)).map(({ group }) => group)).toEqual(["business", "staffing"]);
    const access = new D1ClientAccess(env.DB);
    const found = await access.find(id, "consultant", Date.now());
    if (!found) throw new Error("Seharusnya punya akses.");
    await access.open(found, { userId: "consultant", at: Date.now(), day: "2099-01-01" });
    expect(await audits(client)).toHaveLength(4);
  });

  it("bila catatannya gagal ditulis, datanya tidak dikirim", async () => {
    const { id, client } = await shared(["identity"]);
    const broken = new Proxy(env.DB, {
      get(target, name) {
        const value = Reflect.get(target, name);
        if (name !== "batch") return typeof value === "function" ? value.bind(target) : value;
        return (statements: D1PreparedStatement[]) =>
          target.batch([...statements, target.prepare("SELECT json('rusak')")]);
      },
    });
    const response = await createApp().request(
      `/api/v1/projects/${id}/client`,
      {
        headers: {
          "Sec-Fetch-Site": "same-origin",
          Cookie: "__Host-cic_session=sesi-consultant",
          "X-Expected-Actor": "consultant",
        },
      },
      { ...env, DB: broken },
    );
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("Rahasia");
    expect([await audits(client), await days(id)]).toEqual([[], []]);
  });

  it("Riwayat Aktivitas menampilkan kelompoknya, tanpa nama dan kontak klien", async () => {
    const { id } = await shared(["identity"]);
    await opened(id);
    const response = await request(
      "super-admin",
      "GET",
      "/admin/audit-logs?action=client.data-opened",
    );
    const text = await response.text();
    expect(text).toContain("Identitas pemilik");
    expect(text).not.toMatch(/Pemilik Rahasia|\+62|Usaha Contoh/);
  });
});
