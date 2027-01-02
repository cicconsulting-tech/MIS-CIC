import { z } from "zod";

/** Sisi foto persegi yang disimpan, dalam piksel. */
export const PHOTO_SIZE = 320;
/** Batas berkas asal yang dipilih pengguna; yang dikirim hanya hasil potongannya. */
export const PHOTO_SOURCE_MAX_BYTES = 2 * 1024 * 1024;
export const PHOTO_SOURCE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

const uploadId = z.uuid();

/** Izin sekali pakai untuk mengirim satu foto langsung dari browser ke penyimpanan. */
export const photoUploadSchema = z.strictObject({
  uploadId,
  url: z.url({ protocol: /^https$/ }),
  /** Dikirim apa adanya bersama berkasnya. Tanda tangannya mengunci semua isian ini. */
  fields: z.record(z.string(), z.string()),
});
export type PhotoUpload = z.infer<typeof photoUploadSchema>;
export const photoUploadResponseSchema = z.strictObject({ data: photoUploadSchema });

export const confirmPhotoSchema = z.strictObject({ uploadId });
export type ConfirmPhoto = z.infer<typeof confirmPhotoSchema>;
export const confirmPhotoResponseSchema = z.strictObject({ data: confirmPhotoSchema });
