import { env } from "cloudflare:workers";
import {
  createProjectResponseSchema,
  type ProjectDetail,
  type ProjectPage,
  projectDetailResponseSchema,
  projectPageSchema,
  projectVersionResponseSchema,
} from "@cic/contracts";
import { expect } from "vitest";
import { basic, created, prepareClients, type Role, request } from "./client-api";
import { addUser } from "./fixtures";

export const sql = (query: string, ...values: unknown[]) => env.DB.prepare(query).bind(...values);
export const rowsOf = async (query: string, ...values: unknown[]) =>
  (await sql(query, ...values).all<Record<string, unknown>>()).results;

/** Konsultan bersedia: `consultant` (punya sesi), `k2`, dan `k3`. Yang tidak bersedia: `sibuk`. */
export async function prepareProjects() {
  await prepareClients();
  if ((await rowsOf("SELECT 1 FROM consultants LIMIT 1")).length > 0) return;
  await env.DB.batch(
    ["class_origin", "batch"].map((set) =>
      sql(
        `INSERT INTO master_options (id, set_key, code, label, created_at, updated_at)
         VALUES (?, ?, ?, 'Contoh', 0, 0)`,
        `pilihan-${set}`,
        set,
        `pilihan-${set}`,
      ),
    ),
  );
  for (const id of ["k2", "k3", "sibuk", "arsip"])
    await addUser({ id, roles: ["role-consultant"] });
  await addUser({ id: "k-nonaktif", status: "disabled", roles: ["role-consultant"] });
  const people = ["consultant", "k2", "k3", "sibuk", "arsip", "k-nonaktif"];
  await env.DB.batch(
    people.map((id, index) =>
      sql(
        `INSERT INTO consultants (id, code, user_id, nickname, gender, city_code,
           class_origin_option_id, cohort_option_id, joined_on, is_available,
           availability_confirmed_at, archived_at, created_at, updated_at)
         VALUES (?, ?, ?, 'Contoh', 'male', '3201', 'pilihan-class_origin', 'pilihan-batch',
           '2026-01-01', ?, 0, ?, 0, 0)`,
        `profil-${id}`,
        `CIC-K-9${String(index).padStart(3, "0")}`,
        id,
        id === "sibuk" ? 0 : 1,
        id === "arsip" ? 1 : null,
      ),
    ),
  );
}

export const readyClient = async (changes: Record<string, unknown> = {}) =>
  (await created("operations", basic({ qualification: "qualified", ...changes }))).id;
export const projectBody = (clientId: string, changes: Record<string, unknown> = {}) => ({
  requestId: crypto.randomUUID(),
  type: "assessment",
  clientId,
  name: "Pra-assessment Rahasia",
  leadUserId: "consultant",
  ...changes,
});
export const post = (role: Role | null, path: string, body: unknown) =>
  request(role, "POST", `/projects${path}`, body);
export const createProject = async (clientId: string, changes: Record<string, unknown> = {}) => {
  const response = await post("operations", "", projectBody(clientId, changes));
  expect(response.status, await response.clone().text()).toBe(201);
  return createProjectResponseSchema.parse(await response.json()).data;
};
export const newProject = async (changes: Record<string, unknown> = {}) =>
  (await createProject(await readyClient(), changes)).id;
export const list = async (role: Role, query = ""): Promise<ProjectPage> => {
  const response = await request(role, "GET", `/projects${query}`);
  expect(response.status, await response.clone().text()).toBe(200);
  return projectPageSchema.parse(await response.json());
};
export const detail = async (role: Role, id: string): Promise<ProjectDetail> => {
  const response = await request(role, "GET", `/projects/${id}`);
  expect(response.status, await response.clone().text()).toBe(200);
  return projectDetailResponseSchema.parse(await response.json()).data;
};
export const saved = async (response: Response) => {
  expect(response.status, await response.clone().text()).toBe(200);
  return projectVersionResponseSchema.parse(await response.json()).data.version;
};
export const seats = (id: string) =>
  rowsOf(
    `SELECT id, user_id AS userId, project_role AS role FROM project_members
     WHERE project_id = ? AND left_at IS NULL ORDER BY project_role, user_id`,
    id,
  );
export const leads = async (id: string) =>
  (await seats(id)).filter(({ role }) => role === "lead").map(({ userId }) => userId);
/** Semua yang tidak boleh berubah saat permintaannya ditolak. */
export const stateOf = async (id: string) => ({
  project: await rowsOf("SELECT * FROM projects WHERE id = ?", id),
  members: await rowsOf("SELECT * FROM project_members WHERE project_id = ? ORDER BY rowid", id),
  audits: await rowsOf("SELECT * FROM audit_logs WHERE entity_id = ? ORDER BY id", id),
});
export const untouched = async (id: string, attempt: () => Promise<Response>) => {
  const before = await stateOf(id);
  const response = await attempt();
  expect(await stateOf(id)).toEqual(before);
  return response;
};
