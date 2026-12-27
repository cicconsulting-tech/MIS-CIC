import { env } from "cloudflare:workers";
import { projectListQuerySchema } from "@cic/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { listStatements } from "../src/modules/projects/infrastructure/d1-project-reader";
import { errorOf, move, type Role, request } from "./client-api";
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
} from "./project-api";

beforeEach(prepareProjects);

const SECRET =
  /Rahasia|Usaha|"(statusReason|clientId|businessName|central|manage|memberId|name)":(?!"Nama )/;

describe("yang dilihat menurut cakupan", () => {
  it.each(["super-admin", "management", "operations", "marketing"] as Role[])(
    "%s melihat semua proyek; tindakan hanya untuk pengelola",
    async (role) => {
      const id = await newProject();
      const project = await detail(role, id);
      expect(project.scope).toBe("all");
      const manages = role === "super-admin" || role === "operations";
      expect("manage" in project).toBe(manages);
      expect(project.members.every((member) => "memberId" in member)).toBe(manages);
      expect((await list(role)).data.map((item) => item.id)).toContain(id);
    },
  );

  it("konsultan dan QA hanya melihat proyeknya, tanpa klien dan tanpa nama proyek (P9)", async () => {
    const client = await readyClient({ businessName: "Usaha Rahasia" });
    const mine = await createProject(client, { members: [{ userId: "qa", role: "qa" }] });
    const other = await createProject(client, { leadUserId: "k2" });
    for (const role of ["consultant", "qa"] as Role[]) {
      const page = await list(role, "?pageSize=50");
      expect(page.scope).toBe("assigned");
      const ids = page.data.map(({ id }) => id);
      expect(ids).toContain(mine.id);
      expect(ids).not.toContain(other.id);
      expect(page.meta.total).toBe(ids.length);
      const project = await detail(role, mine.id);
      for (const body of [page, project]) {
        expect(JSON.stringify(body)).not.toMatch(SECRET);
        expect(JSON.stringify(body)).not.toContain(client);
      }
      expect(project.members).toHaveLength(2);
      const hidden = await request(role, "GET", `/projects/${other.id}`);
      const missing = await request(role, "GET", "/projects/tidak-ada");
      expect([hidden.status, missing.status]).toEqual([404, 404]);
      expect((await errorOf(hidden)).message).toBe((await errorOf(missing)).message);
    }
  });

  it("konsultan tidak bisa menebak klien lewat pencarian, saringan, atau jumlah (P9)", async () => {
    const client = await readyClient({ businessName: "Usaha Rahasia" });
    const { code } = await createProject(client);
    for (const q of ["Usaha", "Rahasia", "Pra-assessment", client])
      expect((await list("consultant", `?q=${encodeURIComponent(q)}`)).meta.total).toBe(0);
    expect((await list("consultant", `?q=${code}`)).meta.total).toBe(1);
    for (const id of [client, "tidak-ada"])
      expect((await request("consultant", "GET", `/projects?clientId=${id}`)).status).toBe(403);
    // Tim Pusat memang bisa mencarinya.
    expect((await list("operations", `?clientId=${client}`)).meta.total).toBe(1);
    expect((await list("marketing", "?q=usaha%20rahasia")).meta.total).toBeGreaterThan(0);
  });

  it("kolom klien dan nama proyek tidak pernah di-SELECT untuk cakupan assigned", () => {
    const query = projectListQuerySchema.parse({ q: "x" });
    const { rows, total } = listStatements(query, { scope: "assigned", userId: "u" });
    for (const { sql: text } of [rows, total])
      expect(text).not.toMatch(/clients|client_id|p\.name|status_reason|business_name/);
  });

  it("dikeluarkan: daftar, jumlah, dan rincian berhenti pada permintaan berikutnya (P12)", async () => {
    const id = await newProject({
      leadUserId: "k2",
      members: [{ userId: "consultant", role: "consultant" }],
    });
    const before = (await list("consultant")).meta.total;
    const seat = (await seats(id)).find(({ userId }) => userId === "consultant");
    await saved(await post("operations", `/${id}/members/${seat?.id}/remove`, { version: 1 }));
    const after = await list("consultant", "?pageSize=50");
    expect(after.meta.total).toBe(before - 1);
    expect(after.data.map((item) => item.id)).not.toContain(id);
    expect((await request("consultant", "GET", `/projects/${id}`)).status).toBe(404);
  });

  it("proyek yang ditutup tetap bisa dibaca anggotanya", async () => {
    const id = await newProject();
    await saved(
      await post("operations", `/${id}/status`, {
        version: 1,
        status: "cancelled",
        reason: "Rahasia",
      }),
    );
    const project = await detail("consultant", id);
    expect(project.status).toBe("cancelled");
    expect(JSON.stringify(project)).not.toMatch(SECRET);
  });

  it("klien Tidak lanjut memberi tanda bagi Tim Pusat, dan proyeknya tetap terbuka", async () => {
    const client = await readyClient();
    const { id } = await createProject(client);
    await move(client, "stage-lead-in", "stage-lost", "Alasan");
    expect(await detail("operations", id)).toMatchObject({
      status: "preparation",
      central: { client: { isClosed: true } },
    });
  });

  it("konsultan tetap tidak bisa membuka klien dan CRM", async () => {
    const client = await readyClient();
    await createProject(client);
    for (const path of [`/clients/${client}`, "/crm/board"])
      expect((await request("consultant", "GET", path)).status).toBe(403);
  });

  it("saringan, halaman, dan isian yang tidak dikenal", async () => {
    await newProject();
    await newProject();
    const first = await list("operations", "?pageSize=10&status=preparation&type=assessment");
    expect(first.data.every(({ status }) => status === "preparation")).toBe(true);
    expect(first.data.map(({ code }) => code)).toEqual(
      first.data
        .map(({ code }) => code)
        .toSorted()
        .toReversed(),
    );
    expect((await list("operations", "?type=engagement")).meta.total).toBe(0);
    for (const query of ["?sort=name", "?pageSize=7", "?status=x"])
      expect((await request("operations", "GET", `/projects${query}`)).status).toBe(400);
  });
});

describe("aturan di database, tanpa lewat aplikasi", () => {
  const fails = async (query: string, ...values: unknown[]) =>
    expect(sql(query, ...values).run()).rejects.toThrow();
  const delegate = (project: string, client: string, user: string, id = crypto.randomUUID()) =>
    sql(
      `INSERT INTO client_delegations (id, client_id, user_id, project_id, grant_reason, granted_by, granted_at)
       VALUES (?, ?, ?, ?, 'Alasan', 'operations', 1)`,
      id,
      client,
      user,
      project,
    )
      .run()
      .then(() => id);
  const active = (project: string) =>
    rowsOf(
      "SELECT user_id FROM client_delegations WHERE project_id = ? AND revoked_at IS NULL",
      project,
    );

  it("asal proyek tetap, tidak bisa dihapus, dan yang tertutup tidak bisa dibuka lagi", async () => {
    const id = await newProject();
    const client = await readyClient();
    for (const change of [
      "code = 'CIC-PRJ-2026-9999'",
      "type = 'engagement'",
      `client_id = '${client}'`,
      "created_by = 'qa'",
    ])
      await fails(`UPDATE projects SET ${change} WHERE id = ?`, id);
    await fails("DELETE FROM projects WHERE id = ?", id);
    await fails("DELETE FROM project_members WHERE project_id = ?", id);
    await fails("UPDATE project_members SET project_role = 'qa' WHERE project_id = ?", id);
    await saved(
      await post("operations", `/${id}/status`, {
        version: 1,
        status: "cancelled",
        reason: "Alasan",
      }),
    );
    await fails("UPDATE projects SET status = 'running', closed_at = NULL WHERE id = ?", id);
    await fails(
      "INSERT INTO project_members (id, project_id, user_id, project_role, added_by, joined_at) VALUES ('m', ?, 'k2', 'consultant', 'operations', 1)",
      id,
    );
  });

  it("dua ketua, akun member, dan pendampingan tanpa konfirmasi ditolak", async () => {
    const client = await readyClient();
    const { id } = await createProject(client);
    const other = await newProject();
    const member = (user: string, role: string) =>
      fails(
        "INSERT INTO project_members (id, project_id, user_id, project_role, added_by, joined_at) VALUES (?, ?, ?, ?, 'operations', 1)",
        crypto.randomUUID(),
        id,
        user,
        role,
      );
    await member("k2", "lead");
    await member("k2", "pic");
    await sql(
      `INSERT INTO users (id, realm, email, email_normalized, full_name, created_at, updated_at)
       VALUES ('member-x', 'member', 'm@contoh.test', 'm@contoh.test', 'Member', 0, 0) ON CONFLICT DO NOTHING`,
    ).run();
    await member("member-x", "consultant");

    const engagement = (origin: string | null, confirmed: string | null) =>
      sql(
        `INSERT INTO projects (id, code, type, name, client_id, origin_project_id, admin_confirmed_by,
           admin_confirmed_at, admin_note, idempotency_key, created_by, created_at, updated_at)
         VALUES (?1, 'CIC-PRJ-2020-' || abs(random() % 9000 + 1000), 'engagement', 'Contoh', ?2, ?3, ?4, 1, 'Lengkap', ?1, 'operations', 1, 1)`,
        crypto.randomUUID(),
        client,
        origin,
        confirmed,
      ).run();
    await expect(engagement(id, null)).rejects.toThrow();
    await expect(engagement(other, "operations")).rejects.toThrow(/project_origin_mismatch/);
  });

  it("delegasi hanya untuk anggota aktif klien proyek itu, dan tidak pernah memuat keuangan", async () => {
    const client = await readyClient();
    const { id } = await createProject(client);
    await expect(delegate(id, client, "k2")).rejects.toThrow(/delegation_needs_active_member/);
    await expect(delegate(id, await readyClient(), "consultant")).rejects.toThrow();
    const delegation = await delegate(id, client, "consultant");
    await sql("INSERT INTO client_delegation_groups VALUES (?, 'business')", delegation).run();
    await fails("INSERT INTO client_delegation_groups VALUES (?, 'financial')", delegation);
    await fails("DELETE FROM client_delegations WHERE id = ?", delegation);
    await fails("UPDATE client_delegations SET grant_reason = 'x' WHERE id = ?", delegation);
  });

  it("mengeluarkan anggota, mengganti ketua, dan menutup proyek mencabut delegasinya", async () => {
    const client = await readyClient();
    const { id } = await createProject(client, { members: [{ userId: "k2", role: "consultant" }] });
    await delegate(id, client, "k2");
    await delegate(id, client, "consultant");
    const seat = (await seats(id)).find(({ userId }) => userId === "k2");
    await saved(await post("operations", `/${id}/members/${seat?.id}/remove`, { version: 1 }));
    expect(await active(id)).toEqual([{ user_id: "consultant" }]);
    await saved(
      await post("operations", `/${id}/lead`, {
        version: 2,
        userId: "k3",
        previousLead: "consultant",
      }),
    );
    expect(await active(id)).toEqual([]);
    const again = await delegate(id, client, "k3");
    await saved(
      await post("operations", `/${id}/status`, {
        version: 3,
        status: "cancelled",
        reason: "Alasan",
      }),
    );
    expect(await active(id)).toEqual([]);
    await fails("UPDATE client_delegations SET revoked_at = NULL WHERE id = ?", again);
  });
});

describe("biaya baca", () => {
  it("daftar membaca lewat index, dan rincian tidak menelusuri tabel", async () => {
    const plan = async (text: string, args: unknown[]) =>
      (
        await env.DB.prepare(`EXPLAIN QUERY PLAN ${text}`)
          .bind(...args)
          .all<{ detail: string }>()
      ).results
        .map(({ detail: line }) => line)
        .join("\n");
    const query = projectListQuerySchema.parse({});
    const all = listStatements(query, { scope: "all" }).rows;
    expect(await plan(all.sql, all.args)).toContain("ix_projects_created");
    const status = listStatements({ ...query, status: "running" }, { scope: "all" }).rows;
    expect(await plan(status.sql, status.args)).toContain("ix_projects_status");
    const mine = listStatements(query, { scope: "assigned", userId: "u" }).rows;
    const text = await plan(mine.sql, mine.args);
    expect(text).toContain("ix_project_members_user");
    expect(text).not.toMatch(/SCAN (p|l|project_members)\b(?! USING)/);
  });
});
