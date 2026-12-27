import type { CreateProject } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { ConflictError, StaleVersionError, ValidationError } from "../../../kernel/app-error";
import { assertManagesProjects, assertTypeIsOpen } from "../domain/project";
import type { Candidate, ProjectWriter, SavedProject } from "./ports";

type Dependencies = {
  projects: ProjectWriter;
  newId: () => string;
  now: () => number;
  /** Tanggal WIB, YYYY-MM-DD. */
  dateOf: (at: number) => string;
};
export const NOT_ASSIGNABLE = {
  lead: "Ketua harus konsultan aktif yang bersedia.",
  consultant: "Anggota harus konsultan aktif yang bersedia.",
  qa: "QA proyek harus akun QA yang aktif.",
} as const;

export function createCreateProject({ projects, newId, now, dateOf }: Dependencies) {
  return async (
    actor: Actor,
    { requestId, leadUserId, members, ...input }: CreateProject,
  ): Promise<SavedProject & { status: "created" | "existing" }> => {
    assertManagesProjects(actor);
    assertTypeIsOpen(input.type);
    const earlier = await projects.findByRequest(actor.userId, requestId);
    if (earlier) return { status: "existing", ...earlier };

    const candidates: Candidate[] = [{ userId: leadUserId, role: "lead" }, ...members];
    const check = async () => {
      const problems: Record<string, string> = {};
      if (!(await projects.isReadyForAssessment(input.clientId)))
        problems.clientId = "Pilih klien yang Layak dan masih berjalan.";
      for (const { role } of await projects.findIneligible(candidates))
        problems[role === "lead" ? "leadUserId" : "members"] = NOT_ASSIGNABLE[role];
      if (Object.keys(problems).length > 0) throw new ValidationError(problems);
    };
    await check();

    const at = now();
    try {
      const saved = await projects.create(
        {
          ...input,
          id: newId(),
          requestId,
          year: dateOf(at).slice(0, 4),
          members: candidates.map((candidate) => ({ id: newId(), ...candidate })),
          createdAt: at,
        },
        actor,
      );
      return { status: "created", ...saved };
    } catch (error) {
      // Permintaan yang sama tersimpan oleh kiriman lain di saat bersamaan.
      if (error instanceof ConflictError) {
        const saved = await projects.findByRequest(actor.userId, requestId);
        if (saved) return { status: "existing", ...saved };
      }
      // Klien atau calonnya berubah sesudah diperiksa: pemeriksaan ulang menyebut isian yang tepat.
      if (error instanceof StaleVersionError) await check();
      throw error;
    }
  };
}
