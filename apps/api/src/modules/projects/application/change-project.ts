import type {
  AddProjectMember,
  ChangeProjectLead,
  ChangeProjectStatus,
  UpdateProject,
} from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import {
  BusinessRuleError,
  NotFoundError,
  StaleVersionError,
  ValidationError,
} from "../../../kernel/app-error";
import { assertManagesProjects, assertMoves, assertOpen, isClosed } from "../domain/project";
import { NOT_ASSIGNABLE } from "./create-project";
import type { Candidate, ProjectState, ProjectWriter, Target } from "./ports";
import { PROJECT_NOT_FOUND } from "./read-projects";

type Dependencies = { projects: ProjectWriter; newId: () => string; now: () => number };
type Saved = { version: number };
const CANNOT_STAY =
  "Akun atau peran konsultan ketua lama sudah tidak sah. Pilih keluar dari proyek.";

/**
 * Pola yang sama untuk semua perubahan: baca keadaannya, periksa, lalu simpan pada versi itu. Bila
 * keadaannya berubah di antaranya, pemeriksaan ulang menyebut alasan yang tepat.
 */
export function createChange(
  { projects, now }: Pick<Dependencies, "projects" | "now">,
  assertAllowed: (actor: Actor) => void = assertManagesProjects,
) {
  return async (
    actor: Actor,
    id: string,
    version: number,
    save: (state: ProjectState, target: Target) => Promise<void>,
  ): Promise<Saved> => {
    assertAllowed(actor);
    const attempt = async (state: ProjectState | null) => {
      if (!state) throw new NotFoundError(PROJECT_NOT_FOUND);
      assertOpen(state.status);
      if (state.version !== version) throw new StaleVersionError();
      await save(state, { id, version, at: now() });
    };
    try {
      await attempt(await projects.findState(id));
    } catch (error) {
      if (error instanceof StaleVersionError) {
        const latest = await projects.findState(id);
        if (latest) assertOpen(latest.status);
      }
      throw error;
    }
    return { version: version + 1 };
  };
}

export function createUpdateProject(deps: Omit<Dependencies, "newId">) {
  const change = createChange(deps);
  return async (actor: Actor, id: string, { version, ...fields }: UpdateProject): Promise<Saved> =>
    change(actor, id, version, async (state, target) => {
      const names = ["name", "startsOn", "targetEndsOn"] as const;
      const changed = names.filter((name) => state[name] !== fields[name]);
      await deps.projects.update(target, fields, changed, actor);
    });
}

export function createChangeProjectStatus(deps: Omit<Dependencies, "newId">) {
  const change = createChange(deps);
  return async (
    actor: Actor,
    id: string,
    { version, status: to, reason }: ChangeProjectStatus,
  ): Promise<Saved> =>
    change(actor, id, version, async ({ status: from }, target) => {
      assertMoves(from, to);
      await deps.projects.changeStatus(
        target,
        { from, to, reason: reason ?? null, closes: isClosed(to) },
        actor,
      );
    });
}

/** Diperiksa sebelum menyimpan, dan sekali lagi bila keadaannya berubah di tengah jalan. */
async function whileEligible(
  projects: ProjectWriter,
  candidate: Candidate,
  save: () => Promise<void>,
  staysId: string | null = null,
): Promise<void> {
  const check = async () => {
    if ((await projects.findIneligible([candidate])).length > 0)
      throw new ValidationError({ userId: NOT_ASSIGNABLE[candidate.role] });
    if (staysId !== null && !(await projects.canStayAsConsultant(staysId)))
      throw new ValidationError({ previousLead: CANNOT_STAY });
  };
  await check();
  try {
    await save();
  } catch (error) {
    if (error instanceof StaleVersionError) await check();
    throw error;
  }
}

export function createAddProjectMember(deps: Dependencies) {
  const change = createChange(deps);
  return async (
    actor: Actor,
    id: string,
    { version, userId, role }: AddProjectMember,
  ): Promise<Saved> =>
    change(actor, id, version, async ({ members }, target) => {
      if (members.some((member) => member.userId === userId))
        throw new ValidationError({ userId: "Orang ini sudah menjadi anggota proyek." });
      const seat = { id: deps.newId(), userId, role };
      await whileEligible(deps.projects, seat, () => deps.projects.addMember(target, seat, actor));
    });
}

export function createRemoveProjectMember(deps: Omit<Dependencies, "newId">) {
  const change = createChange(deps);
  return async (
    actor: Actor,
    id: string,
    memberId: string,
    { version }: { version: number },
  ): Promise<Saved> =>
    change(actor, id, version, async ({ members }, target) => {
      const seat = members.find((member) => member.id === memberId);
      if (!seat) throw new NotFoundError("Anggota ini tidak ditemukan.");
      if (seat.role === "lead")
        throw new BusinessRuleError("Ketua tidak bisa dikeluarkan. Ganti ketuanya dulu.");
      await deps.projects.removeMember(target, seat, actor);
    });
}

export function createChangeProjectLead(deps: Dependencies) {
  const change = createChange(deps);
  return async (
    actor: Actor,
    id: string,
    { version, userId, previousLead }: ChangeProjectLead,
  ): Promise<Saved> =>
    change(actor, id, version, async ({ members }, target) => {
      const previous = members.find(({ role }) => role === "lead");
      if (!previous) throw new Error("Proyek tidak punya ketua aktif.");
      if (previous.userId === userId)
        throw new ValidationError({ userId: "Orang ini sudah menjadi ketua." });
      const next = { id: deps.newId(), userId, role: "lead" as const };
      const save = () =>
        deps.projects.replaceLead(
          target,
          {
            previous,
            next,
            promoted: members.find((member) => member.userId === userId) ?? null,
            // Pekerjaan yang sedang berjalan: akunnya harus sah, tetapi tidak perlu bersedia (BR-06).
            stays:
              previousLead === "consultant"
                ? { id: deps.newId(), userId: previous.userId, role: "consultant" }
                : null,
          },
          actor,
        );
      const staysId = previousLead === "consultant" ? previous.userId : null;
      await whileEligible(deps.projects, next, save, staysId);
    });
}
