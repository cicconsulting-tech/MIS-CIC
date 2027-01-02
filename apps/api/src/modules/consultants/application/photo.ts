import { type ConfirmPhoto, PHOTO_SIZE, type PhotoUpload } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { BusinessRuleError, NotFoundError, RateLimitedError } from "../../../kernel/app-error";
import type { MediaAsset, MediaStorage } from "../../../kernel/media-storage";
import type { ConsultantPhotos, ConsultantRepository } from "./ports";

const HOUR_MS = 3_600_000;
/** Batas permintaan izin unggah per konsultan. */
export const UPLOADS_PER_HOUR = 10;
/** Izin Cloudinary berlaku satu jam. Sesudah dua jam, namanya pasti tidak bisa terisi lagi. */
export const SETTLED_MS = 2 * HOUR_MS;
const CLEANUP_BATCH = 8;
/** Foto 320 piksel biasanya 20 sampai 60 KB. */
const MAX_STORED_BYTES = 512 * 1024;

type Dependencies = {
  consultants: Pick<ConsultantRepository, "findByUserId">;
  photos: ConsultantPhotos;
  /** Null bila penyimpanannya belum diatur di lingkungan ini. */
  media: MediaStorage | null;
  now: () => number;
};

const isExpected = ({ format, width, height, bytes }: MediaAsset) =>
  format === "jpg" && width === PHOTO_SIZE && height === PHOTO_SIZE && bytes <= MAX_STORED_BYTES;

/** Pemilik selalu dari sesi, tidak pernah dari input. */
async function ownPhotos({ consultants, media }: Dependencies, actor: Actor) {
  const consultant = await consultants.findByUserId(actor.userId);
  if (!consultant) throw new NotFoundError("Anda belum punya profil konsultan.");
  if (consultant.archivedAt !== null)
    throw new BusinessRuleError("Profil Anda diarsipkan, jadi fotonya tidak bisa diubah.");
  if (!media) throw new BusinessRuleError("Unggah foto belum tersedia.");
  return { consultantId: consultant.id, media };
}

/**
 * Menghapus berkas yang sudah tidak dipakai: foto lama, dan unggahan yang tidak pernah selesai.
 * Barisnya baru dilupakan sesudah izin unggahnya pasti berakhir, karena sebelum itu nama yang sama
 * masih bisa terisi lagi. Yang gagal dicoba lagi pada perubahan foto berikutnya, milik siapa pun.
 */
async function cleanUp(
  { photos, now }: Dependencies,
  media: MediaStorage,
  consultantId: string,
): Promise<void> {
  const at = now();
  const settledBefore = at - SETTLED_MS;
  const unused = await photos.listUnused(
    { baseUrl: media.baseUrl, pendingBefore: settledBefore, first: consultantId },
    CLEANUP_BATCH,
  );
  await Promise.allSettled(
    unused.map(async ({ id, publicId }) => {
      // Baru saja dipakai oleh konfirmasi yang terlambat: berkasnya jangan dihapus.
      if (!(await photos.claim(id, at))) return;
      await media.remove(publicId);
      await photos.forget(id, settledBefore);
    }),
  );
}

export function createStartPhotoUpload(deps: Dependencies & { newId: () => string }) {
  return async (actor: Actor): Promise<PhotoUpload> => {
    const { consultantId, media } = await ownPhotos(deps, actor);
    const uploadId = deps.newId();
    const at = deps.now();
    const publicId = media.publicIdOf("consultants", uploadId);
    const isReserved = await deps.photos.reserve(
      { id: uploadId, consultantId, publicId, baseUrl: media.baseUrl, at },
      { max: UPLOADS_PER_HOUR, since: at - HOUR_MS },
    );
    if (!isReserved)
      throw new RateLimitedError("Terlalu banyak percobaan unggah. Coba lagi satu jam lagi.");
    return { uploadId, ...(await media.signUpload(publicId, { size: PHOTO_SIZE, at })) };
  };
}

/** Mengulang konfirmasi yang sama aman: jawaban pertamanya mungkin hilang di jalan. */
export function createConfirmPhoto(deps: Dependencies) {
  return async (actor: Actor, { uploadId }: ConfirmPhoto): Promise<ConfirmPhoto> => {
    const { consultantId, media } = await ownPhotos(deps, actor);
    const upload = await deps.photos.find(uploadId, consultantId);
    if (!upload || upload.baseUrl !== media.baseUrl)
      throw new NotFoundError("Unggahan ini tidak ditemukan.");
    if (upload.status === "active") return { uploadId };
    if (upload.status === "retired")
      throw new BusinessRuleError("Unggahan ini sudah tidak berlaku. Pilih fotonya lagi.");

    const asset = await media.find(upload.publicId);
    if (!asset) throw new BusinessRuleError("Fotonya belum sampai. Coba unggah lagi.");
    if (!isExpected(asset)) {
      await deps.photos.retire(uploadId, deps.now());
      await cleanUp(deps, media, consultantId).catch(() => undefined);
      throw new BusinessRuleError("Foto ini tidak bisa dipakai. Pilih foto lain.");
    }
    await deps.photos.activate({ id: uploadId, consultantId, asset }, actor, deps.now());
    await cleanUp(deps, media, consultantId).catch(() => undefined);
    return { uploadId };
  };
}

export function createRemovePhoto(deps: Dependencies) {
  return async (actor: Actor): Promise<void> => {
    const { consultantId, media } = await ownPhotos(deps, actor);
    if (!(await deps.photos.removeActive(consultantId, actor, deps.now())))
      throw new NotFoundError("Anda belum punya foto.");
    await cleanUp(deps, media, consultantId).catch(() => undefined);
  };
}
