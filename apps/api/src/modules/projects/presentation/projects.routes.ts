import {
  type AddProjectMember,
  addProjectMemberSchema,
  type ChangeProjectLead,
  type ChangeProjectStatus,
  type CreateProject,
  changeProjectLeadSchema,
  changeProjectStatusSchema,
  createProjectSchema,
  type DelegatedClient,
  type ProjectDetail,
  type ProjectListQuery,
  type ProjectPage,
  type ProjectRole,
  type ProjectType,
  projectFormOptionsQuerySchema,
  projectListQuerySchema,
  projectMemberOptionsQuerySchema,
  removeProjectMemberSchema,
  type SetDelegation,
  setDelegationSchema,
  type UpdateProject,
  updateProjectSchema,
} from "@cic/contracts";
import { Hono } from "hono";
import type { Actor } from "../../../kernel/actor";
import { requires } from "../../../platform/http/authenticate";
import type { HttpEnv } from "../../../platform/http/http-env";
import { sameActor } from "../../../platform/http/same-actor";
import { validate } from "../../../platform/http/validate";

type Saved = { version: number };
type ClientOption = { id: string; code: string; businessName: string };
type MemberOption = { userId: string; name: string; origin: "central" | "regional" };
export type ProjectServices = {
  listProjects: (actor: Actor, query: ProjectListQuery) => Promise<ProjectPage>;
  getProject: (actor: Actor, id: string) => Promise<ProjectDetail>;
  /** Data klien yang didelegasikan kepada orang ini di proyek itu. */
  openClient: (actor: Actor, id: string) => Promise<DelegatedClient>;
  createProject: (
    actor: Actor,
    input: CreateProject,
  ) => Promise<{ status: "created" | "existing"; id: string; code: string }>;
  updateProject: (actor: Actor, id: string, input: UpdateProject) => Promise<Saved>;
  changeStatus: (actor: Actor, id: string, input: ChangeProjectStatus) => Promise<Saved>;
  addMember: (actor: Actor, id: string, input: AddProjectMember) => Promise<Saved>;
  removeMember: (actor: Actor, id: string, memberId: string, input: Saved) => Promise<Saved>;
  changeLead: (actor: Actor, id: string, input: ChangeProjectLead) => Promise<Saved>;
  setDelegation: (
    actor: Actor,
    id: string,
    memberId: string,
    input: SetDelegation,
  ) => Promise<Saved>;
  listClients: (
    actor: Actor,
    query: { type: ProjectType; q: string },
  ) => Promise<{ clients: ClientOption[] }>;
  listCandidates: (
    actor: Actor,
    query: { role: ProjectRole; q: string },
  ) => Promise<MemberOption[]>;
};

/** `requires` memeriksa izin dasarnya; cakupan dan keadaan proyek diperiksa use case. */
export function createProjectRoutes(services: (env: Env) => ProjectServices): Hono<HttpEnv> {
  const canRead = requires("projects.read");
  const canManage = requires("projects.manage");
  const canDelegate = requires("clients.delegate");

  return (
    new Hono<HttpEnv>()
      .get("/", canRead, sameActor, validate("query", projectListQuerySchema), async (c) =>
        c.json(await services(c.env).listProjects(c.get("actor"), c.req.valid("query"))),
      )
      .post("/", canManage, sameActor, validate("json", createProjectSchema), async (c) => {
        const data = await services(c.env).createProject(c.get("actor"), c.req.valid("json"));
        return c.json({ data }, data.status === "created" ? 201 : 200);
      })
      .get(
        "/form-options",
        canManage,
        sameActor,
        validate("query", projectFormOptionsQuerySchema),
        async (c) =>
          c.json({ data: await services(c.env).listClients(c.get("actor"), c.req.valid("query")) }),
      )
      .get(
        "/member-options",
        canManage,
        sameActor,
        validate("query", projectMemberOptionsQuerySchema),
        async (c) => {
          const { listCandidates } = services(c.env);
          return c.json({ data: await listCandidates(c.get("actor"), c.req.valid("query")) });
        },
      )
      .get("/:id", canRead, sameActor, async (c) =>
        c.json({ data: await services(c.env).getProject(c.get("actor"), c.req.param("id")) }),
      )
      // Izin dasarnya sama dengan membuka proyek; yang menentukan adalah delegasinya.
      .get("/:id/client", canRead, sameActor, async (c) =>
        c.json({ data: await services(c.env).openClient(c.get("actor"), c.req.param("id")) }),
      )
      .patch("/:id", canManage, sameActor, validate("json", updateProjectSchema), async (c) => {
        const { updateProject } = services(c.env);
        const data = await updateProject(c.get("actor"), c.req.param("id"), c.req.valid("json"));
        return c.json({ data });
      })
      .post(
        "/:id/status",
        canManage,
        sameActor,
        validate("json", changeProjectStatusSchema),
        async (c) => {
          const { changeStatus } = services(c.env);
          const data = await changeStatus(c.get("actor"), c.req.param("id"), c.req.valid("json"));
          return c.json({ data });
        },
      )
      .post(
        "/:id/members",
        canManage,
        sameActor,
        validate("json", addProjectMemberSchema),
        async (c) => {
          const { addMember } = services(c.env);
          const data = await addMember(c.get("actor"), c.req.param("id"), c.req.valid("json"));
          return c.json({ data });
        },
      )
      .post(
        "/:id/members/:memberId/remove",
        canManage,
        sameActor,
        validate("json", removeProjectMemberSchema),
        async (c) => {
          const { id, memberId } = c.req.param();
          const { removeMember } = services(c.env);
          return c.json({
            data: await removeMember(c.get("actor"), id, memberId, c.req.valid("json")),
          });
        },
      )
      .put(
        "/:id/members/:memberId/delegation",
        canDelegate,
        sameActor,
        validate("json", setDelegationSchema),
        async (c) => {
          const { id, memberId } = c.req.param();
          const { setDelegation } = services(c.env);
          const data = await setDelegation(c.get("actor"), id, memberId, c.req.valid("json"));
          return c.json({ data });
        },
      )
      .post(
        "/:id/lead",
        canManage,
        sameActor,
        validate("json", changeProjectLeadSchema),
        async (c) => {
          const { changeLead } = services(c.env);
          const data = await changeLead(c.get("actor"), c.req.param("id"), c.req.valid("json"));
          return c.json({ data });
        },
      )
  );
}
