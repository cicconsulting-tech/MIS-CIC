import type { Actor } from "../../../kernel/actor";
import { StaleVersionError } from "../../../kernel/app-error";
import type { MediaStorage } from "../../../kernel/media-storage";
import { auditLog } from "../../../platform/database/audit-log";
import { D1UnitOfWork } from "../../../platform/database/d1-unit-of-work";
import type { ConsultantPhotos } from "../application/ports";

/** Foto yang berlaku untuk `c`. Index: ux_consultant_photos_active. */
export const PHOTO_JOIN =
  "LEFT JOIN consultant_photos ph ON ph.consultant_id = c.id AND ph.status = 'active'";
export const PHOTO_COLUMNS =
  "ph.public_id AS photo_id, ph.base_url AS photo_base, ph.format AS photo_format";
export type PhotoColumns = {
  photo_id: string | null;
  photo_base: string | null;
  photo_format: string | null;
};

/** Alamat lihat dibuat saat menjawab, dan tidak pernah disimpan. Tanpa foto, kolomnya tidak ada. */
export async function photoOf(
  media: MediaStorage | null,
  { photo_id, photo_base, photo_format }: PhotoColumns,
): Promise<{ photoUrl?: string }> {
  if (!media || !photo_id || !photo_base || !photo_format) return {};
  const ref = { publicId: photo_id, baseUrl: photo_base, format: photo_format };
  const photoUrl = await media.viewUrl(ref);
  return photoUrl ? { photoUrl } : {};
}

export class D1ConsultantPhotos implements ConsultantPhotos {
  constructor(private readonly db: D1Database) {}

  /** Batasnya dihitung di perintah yang sama, supaya tidak balapan. */
  async reserve(
    upload: Parameters<ConsultantPhotos["reserve"]>[0],
    { max, since }: { max: number; since: number },
  ): Promise<boolean> {
    const { id, consultantId, publicId, baseUrl, at } = upload;
    const { meta } = await this.db
      .prepare(
        `INSERT INTO consultant_photos (id, consultant_id, public_id, base_url, created_at, updated_at)
         SELECT ?1, ?2, ?3, ?4, ?5, ?5
         WHERE (SELECT COUNT(*) FROM consultant_photos
                WHERE consultant_id = ?2 AND created_at > ?6) < ?7`,
      )
      .bind(id, consultantId, publicId, baseUrl, at, since, max)
      .run();
    return meta.changes === 1;
  }

  find(id: string, consultantId: string) {
    return this.db
      .prepare(
        `SELECT status, public_id AS publicId, base_url AS baseUrl FROM consultant_photos
         WHERE id = ? AND consultant_id = ?`,
      )
      .bind(id, consultantId)
      .first<{ status: "pending" | "active" | "retired"; publicId: string; baseUrl: string }>();
  }

  async activate(
    { id, consultantId, asset }: Parameters<ConsultantPhotos["activate"]>[0],
    actor: Actor,
    at: number,
  ): Promise<void> {
    await new D1UnitOfWork(this.db)
      .add(this.#retireActive(consultantId, at))
      .addVersioned(
        this.db
          .prepare(
            `UPDATE consultant_photos SET status = 'active', asset_id = ?, format = ?, width = ?,
               height = ?, bytes = ?, updated_at = ?
             WHERE id = ? AND consultant_id = ? AND status = 'pending'
               AND EXISTS (SELECT 1 FROM consultants c
                           WHERE c.id = consultant_id AND c.archived_at IS NULL)`,
          )
          .bind(
            asset.assetId,
            asset.format,
            asset.width,
            asset.height,
            asset.bytes,
            at,
            id,
            consultantId,
          ),
      )
      .add(this.#audit("consultant.photo-updated", consultantId, actor, at))
      .commit();
  }

  async removeActive(consultantId: string, actor: Actor, at: number): Promise<boolean> {
    try {
      await new D1UnitOfWork(this.db)
        .addVersioned(this.#retireActive(consultantId, at))
        .add(this.#audit("consultant.photo-removed", consultantId, actor, at))
        .commit();
      return true;
    } catch (error) {
      if (error instanceof StaleVersionError) return false;
      throw error;
    }
  }

  async retire(id: string, at: number): Promise<void> {
    await this.db
      .prepare(
        "UPDATE consultant_photos SET status = 'retired', updated_at = ? WHERE id = ? AND status = 'pending'",
      )
      .bind(at, id)
      .run();
  }

  /**
   * Milik `first` lebih dulu, yang terbaru di depan, supaya foto yang baru diganti langsung terhapus.
   * Selebihnya yang paling lama tidak dicoba, jadi satu berkas yang selalu gagal tidak menahan.
   */
  async listUnused(
    { baseUrl, pendingBefore, first }: Parameters<ConsultantPhotos["listUnused"]>[0],
    limit: number,
  ) {
    const { results } = await this.db
      .prepare(
        `SELECT id, public_id AS publicId FROM consultant_photos
         WHERE status <> 'active' AND (status = 'retired' OR created_at < ?1) AND base_url = ?2
         ORDER BY consultant_id = ?3 DESC,
           CASE WHEN consultant_id = ?3 THEN -updated_at ELSE updated_at END
         LIMIT ?4`,
      )
      .bind(pendingBefore, baseUrl, first, limit)
      .all<{ id: string; publicId: string }>();
    return results;
  }

  async claim(id: string, at: number): Promise<boolean> {
    const { meta } = await this.db
      .prepare(
        "UPDATE consultant_photos SET status = 'retired', updated_at = ? WHERE id = ? AND status <> 'active'",
      )
      .bind(at, id)
      .run();
    return meta.changes === 1;
  }

  async forget(id: string, createdBefore: number): Promise<void> {
    await this.db
      .prepare(
        "DELETE FROM consultant_photos WHERE id = ? AND status = 'retired' AND created_at < ?",
      )
      .bind(id, createdBefore)
      .run();
  }

  #retireActive(consultantId: string, at: number) {
    return this.db
      .prepare(
        "UPDATE consultant_photos SET status = 'retired', updated_at = ? WHERE consultant_id = ? AND status = 'active'",
      )
      .bind(at, consultantId);
  }

  #audit(action: string, consultantId: string, actor: Actor, at: number) {
    return auditLog(this.db, {
      actor,
      action,
      entityType: "consultant",
      entityId: consultantId,
      at,
    });
  }
}
