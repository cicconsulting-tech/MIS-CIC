import type { Actor } from "../../../kernel/actor";
import { BusinessRuleError, ConflictError } from "../../../kernel/app-error";
import { auditLog } from "../../../platform/database/audit-log";
import { D1UnitOfWork } from "../../../platform/database/d1-unit-of-work";
import { incrementSequence } from "../../../platform/database/number-sequence";
import { READY_FOR_ASSESSMENT } from "../../clients/public";
import { VALID_CONSULTANT } from "../../consultants/public";
import type {
  Candidate,
  LeadChange,
  NewProject,
  ProjectFields,
  ProjectState,
  ProjectWriter,
  SavedProject,
  Seat,
  Target,
} from "../application/ports";
import type { ProjectStatus } from "../domain/project";
import { ELIGIBLE_AS_WANTED } from "./people";

const MEMBER_LIMIT = 200;
/** Jumlahnya harus persis; selain itu seluruh batch batal seperti versi yang usang. */
const mustEqual = (count: string) =>
  `SELECT CASE WHEN (${count}) = ? THEN 1 ELSE json('stale_version') END`;

export class D1ProjectWriter implements ProjectWriter {
  constructor(private readonly db: D1Database) {}

  async findByRequest(userId: string, requestId: string): Promise<SavedProject | null> {
    return this.db
      .prepare("SELECT id, code FROM projects WHERE created_by = ? AND idempotency_key = ? LIMIT 1")
      .bind(userId, requestId)
      .first<SavedProject>();
  }

  async isReadyForAssessment(clientId: string): Promise<boolean> {
    const found = await this.db
      .prepare(`SELECT 1 FROM clients c WHERE c.id = ? AND ${READY_FOR_ASSESSMENT} LIMIT 1`)
      .bind(clientId)
      .first();
    return found !== null;
  }

  async findIneligible(candidates: readonly Candidate[]): Promise<Candidate[]> {
    const { results } = await this.db
      .prepare(
        `SELECT json_extract(wanted.value, '$.userId') AS userId,
           json_extract(wanted.value, '$.role') AS role
         FROM json_each(?) AS wanted
         LEFT JOIN users u ON u.id = json_extract(wanted.value, '$.userId')
         WHERE u.id IS NULL OR NOT ${ELIGIBLE_AS_WANTED} LIMIT 50`,
      )
      .bind(JSON.stringify(candidates))
      .all<Candidate>();
    return results;
  }

  async canStayAsConsultant(userId: string): Promise<boolean> {
    const found = await this.db
      .prepare(`SELECT 1 FROM users u WHERE u.id = ? AND ${VALID_CONSULTANT} LIMIT 1`)
      .bind(userId)
      .first();
    return found !== null;
  }

  async findState(id: string): Promise<ProjectState | null> {
    const [project, members] = await this.db.batch<Record<string, unknown>>([
      this.db
        .prepare(
          `SELECT id, version, status, name, starts_on AS startsOn, target_ends_on AS targetEndsOn
           FROM projects WHERE id = ? LIMIT 1`,
        )
        .bind(id),
      this.db
        .prepare(
          `SELECT id, user_id AS userId, project_role AS role FROM project_members
           WHERE project_id = ? AND left_at IS NULL LIMIT ?`,
        )
        .bind(id, MEMBER_LIMIT),
    ]);
    const row = project?.results[0] as Omit<ProjectState, "members"> | undefined;
    return row ? { ...row, members: (members?.results ?? []) as Seat[] } : null;
  }

  /**
   * Klien dan semua calon diperiksa lagi di dalam batch yang sama. Bila salah satunya tidak lagi
   * memenuhi syarat, tidak ada yang tersimpan, termasuk nomor kodenya.
   */
  async create(project: NewProject, actor: Actor): Promise<SavedProject> {
    const { id, type, members, createdAt: at } = project;
    const sequence = `project:${project.year}`;
    const work = new D1UnitOfWork(this.db).add(incrementSequence(this.db, sequence)).addVersioned(
      this.db
        .prepare(
          `INSERT INTO projects (id, code, type, name, client_id, starts_on, target_ends_on,
               idempotency_key, created_by, created_at, updated_at)
             SELECT ?, 'CIC-PRJ-' || ? || '-' || printf('%04d', s.last_value), ?, ?, c.id, ?, ?,
               ?, ?, ?, ?
             FROM number_sequences s JOIN clients c ON c.id = ?
             WHERE s.scope_key = ? AND ${READY_FOR_ASSESSMENT}`,
        )
        .bind(
          id,
          project.year,
          type,
          project.name,
          project.startsOn,
          project.targetEndsOn,
          project.requestId,
          actor.userId,
          at,
          at,
          project.clientId,
          sequence,
        ),
    );
    this.#seat(work, id, members, { actor, at }).add(
      auditLog(this.db, {
        actor,
        action: "project.created",
        entityType: "project",
        entityId: id,
        metadata: { type, members: members.length },
        at,
      }),
    );
    await this.#commit(work);
    const saved = await this.findByRequest(actor.userId, project.requestId);
    if (!saved) throw new Error("Proyek yang baru disimpan tidak ditemukan.");
    return saved;
  }

  async update(target: Target, fields: ProjectFields, changed: readonly string[], actor: Actor) {
    const work = this.#change(target, "name = ?, starts_on = ?, target_ends_on = ?", [
      fields.name,
      fields.startsOn,
      fields.targetEndsOn,
    ]);
    // Nama kolomnya saja. Nama proyek bisa menyebut klien, jadi isinya tidak dicatat.
    await this.#commit(this.#log(work, target, actor, "project.updated", { fields: changed }));
  }

  /** Delegasi data klien ikut dicabut trigger saat proyek ditutup. */
  async changeStatus(
    target: Target,
    change: { from: ProjectStatus; to: ProjectStatus; reason: string | null; closes: boolean },
    actor: Actor,
  ) {
    const { from, to, reason, closes } = change;
    const work = this.#change(target, "status = ?, status_reason = ?, closed_at = ?", [
      to,
      reason,
      closes ? target.at : null,
    ]);
    await this.#commit(this.#log(work, target, actor, "project.status-changed", { from, to }));
  }

  async addMember(target: Target, seat: Seat, actor: Actor) {
    const work = this.#seat(this.#change(target), target.id, [seat], {
      actor,
      at: target.at,
    });
    const { userId, role } = seat;
    await this.#commit(this.#log(work, target, actor, "project.member-added", { userId, role }));
  }

  async removeMember(target: Target, seat: Seat, actor: Actor) {
    const work = this.#leave(this.#change(target), target, seat);
    const { userId, role } = seat;
    await this.#commit(this.#log(work, target, actor, "project.member-removed", { userId, role }));
  }

  /** Ketua lama keluar dan ketua baru masuk di batch yang sama, jadi tidak pernah nol atau dua. */
  async replaceLead(target: Target, { previous, next, promoted, stays }: LeadChange, actor: Actor) {
    const work = this.#leave(this.#change(target), target, previous);
    if (promoted) this.#leave(work, target, promoted);
    this.#seat(work, target.id, [next], { actor, at: target.at });
    if (stays)
      this.#seat(work, target.id, [stays], { actor, at: target.at, condition: VALID_CONSULTANT });
    await this.#commit(
      this.#log(work, target, actor, "project.lead-changed", {
        from: previous.userId,
        to: next.userId,
        previousLead: stays ? "consultant" : "leave",
      }),
    );
  }

  /** Setiap perubahan, termasuk anggota, menaikkan versi proyeknya. */
  #change(target: Target, set = "", values: (string | number | null)[] = []): D1UnitOfWork {
    return new D1UnitOfWork(this.db).addVersioned(
      this.db
        .prepare(
          `UPDATE projects SET ${set ? `${set}, ` : ""}version = version + 1, updated_at = ?
           WHERE id = ? AND version = ? AND closed_at IS NULL`,
        )
        .bind(...values, target.at, target.id, target.version),
    );
  }

  #leave(work: D1UnitOfWork, target: Target, seat: Seat): D1UnitOfWork {
    return work.addVersioned(
      this.db
        .prepare(
          "UPDATE project_members SET left_at = ? WHERE id = ? AND project_id = ? AND left_at IS NULL",
        )
        .bind(target.at, seat.id, target.id),
    );
  }

  /** Syaratnya diperiksa lagi saat batch berjalan. Semua masuk, atau batchnya batal. */
  #seat(
    work: D1UnitOfWork,
    projectId: string,
    seats: readonly Seat[],
    { actor, at, condition = ELIGIBLE_AS_WANTED }: { actor: Actor; at: number; condition?: string },
  ): D1UnitOfWork {
    const wanted = JSON.stringify(seats);
    return work
      .add(
        this.db
          .prepare(
            `INSERT INTO project_members (id, project_id, user_id, project_role, added_by, joined_at)
             SELECT json_extract(wanted.value, '$.id'), ?, u.id, json_extract(wanted.value, '$.role'), ?, ?
             FROM json_each(?) AS wanted JOIN users u ON u.id = json_extract(wanted.value, '$.userId')
             WHERE ${condition}`,
          )
          .bind(projectId, actor.userId, at, wanted),
      )
      .add(
        this.db
          .prepare(
            mustEqual(`SELECT COUNT(*) FROM project_members
              WHERE id IN (SELECT json_extract(value, '$.id') FROM json_each(?))`),
          )
          .bind(wanted, seats.length),
      );
  }

  /** ID, peran, dan nama kolom saja: tanpa nama klien, nama proyek, dan alasan. */
  #log(
    work: D1UnitOfWork,
    target: Target,
    actor: Actor,
    action: string,
    metadata: Record<string, unknown>,
  ): D1UnitOfWork {
    const { id: entityId, at } = target;
    return work.add(
      auditLog(this.db, { actor, action, entityType: "project", entityId, metadata, at }),
    );
  }

  async #commit(work: D1UnitOfWork): Promise<void> {
    try {
      await work.commit();
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("project_is_closed"))
        throw new BusinessRuleError("Proyek ini sudah ditutup, jadi tidak bisa diubah.", {
          cause: error,
        });
      if (/UNIQUE.*projects\.idempotency_key/.test(message))
        throw new ConflictError("Proyek ini sudah tersimpan.", { cause: error });
      throw error;
    }
  }
}
