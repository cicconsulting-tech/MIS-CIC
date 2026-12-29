import type {
  ProjectDetail,
  ProjectListQuery,
  ProjectMemberOptionsQuery,
  ProjectPage,
  ProjectType,
} from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { ForbiddenError, NotFoundError } from "../../../kernel/app-error";
import {
  assertManagesProjects,
  assertTypeIsOpen,
  delegatesClients,
  managesProjects,
  viewerOf,
} from "../domain/project";
import type { ProjectReader } from "./ports";

type Dependencies = { reader: ProjectReader };
export const PROJECT_NOT_FOUND = "Proyek ini tidak ditemukan.";

export function createListProjects({ reader }: Dependencies) {
  return async (actor: Actor, query: ProjectListQuery): Promise<ProjectPage> => {
    const viewer = viewerOf(actor);
    // Tanpa ini, jumlah barisnya memberi tahu klien siapa pemilik proyek yang diikuti.
    if (viewer.scope !== "all" && query.clientId !== undefined)
      throw new ForbiddenError("Anda tidak punya izin menyaring proyek menurut klien.");
    return reader.list(query, viewer);
  };
}

export function createGetProject({ reader, now }: Dependencies & { now: () => number }) {
  return async (actor: Actor, id: string): Promise<ProjectDetail> => {
    const project = await reader.find(id, viewerOf(actor), {
      manages: managesProjects(actor),
      delegates: delegatesClients(actor),
      at: now(),
    });
    if (!project) throw new NotFoundError(PROJECT_NOT_FOUND);
    return project;
  };
}

export function createListProjectClients({ reader }: Dependencies) {
  return async (actor: Actor, { type, q }: { type: ProjectType; q: string }) => {
    assertManagesProjects(actor);
    assertTypeIsOpen(type);
    return { clients: await reader.listReadyClients(q) };
  };
}

export function createListProjectCandidates({ reader }: Dependencies) {
  return async (actor: Actor, query: ProjectMemberOptionsQuery) => {
    assertManagesProjects(actor);
    return reader.listCandidates(query);
  };
}
