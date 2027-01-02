import { PHOTO_SIZE, PHOTO_SOURCE_MAX_BYTES, PHOTO_SOURCE_TYPES } from "@cic/contracts";
import type { Square } from "./crop";

/** Alasan berkas ini tidak bisa dipakai, atau null. Server memeriksa ulang hasilnya. */
export function fileProblem({ type, size }: Pick<File, "type" | "size">): string | null {
  if (!PHOTO_SOURCE_TYPES.some((allowed) => allowed === type))
    return "Pilih foto JPG, PNG, atau WebP.";
  if (size > PHOTO_SOURCE_MAX_BYTES) return "Ukuran foto paling besar 2 MB.";
  return null;
}

/** Arah foto dari kamera HP ikut diterapkan. */
export const readImage = (file: File): Promise<ImageBitmap> =>
  createImageBitmap(file, { imageOrientation: "from-image" });

/** Menggambar potongannya memenuhi kanvas. Bagian tembus pandang menjadi putih. */
export function drawSquare(
  canvas: HTMLCanvasElement,
  image: CanvasImageSource,
  { x, y, side }: Square,
): void {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Kanvas tidak tersedia.");
  context.imageSmoothingQuality = "high";
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, x, y, side, side, 0, 0, canvas.width, canvas.height);
}

/** JPEG persegi siap kirim. Digambar ulang, jadi lokasi dan data kamera di berkas asal tidak ikut. */
export async function cropToFile(image: CanvasImageSource, square: Square): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  drawSquare(canvas, image, square);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Foto gagal dipotong."))),
      "image/jpeg",
      0.9,
    ),
  );
}
