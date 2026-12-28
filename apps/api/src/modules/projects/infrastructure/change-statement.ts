import { D1UnitOfWork } from "../../../platform/database/d1-unit-of-work";
import type { Target } from "../application/ports";

/** Awal setiap perubahan proyek, termasuk anggota dan delegasinya: versinya cocok, lalu naik. */
export function changeProject(
  db: D1Database,
  target: Target,
  set = "",
  values: (string | number | null)[] = [],
): D1UnitOfWork {
  return new D1UnitOfWork(db).addVersioned(
    db
      .prepare(
        `UPDATE projects SET ${set ? `${set}, ` : ""}version = version + 1, updated_at = ?
         WHERE id = ? AND version = ? AND closed_at IS NULL`,
      )
      .bind(...values, target.at, target.id, target.version),
  );
}
