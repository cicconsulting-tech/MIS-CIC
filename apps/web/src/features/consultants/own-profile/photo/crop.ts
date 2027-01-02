/** Bagian persegi dari gambar asal, dalam piksel gambar asal. */
export type Square = { x: number; y: number; side: number };
type Size = { width: number; height: number };

export const MAX_ZOOM = 4;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Persegi terbesar di tengah. */
export const initialSquare = (image: Size): Square => zoomTo(image, 1);

/** Memperbesar di sekitar titik tengah potongan yang sekarang, tanpa keluar dari gambarnya. */
export function zoomTo(image: Size, zoom: number, current?: Square): Square {
  const side = Math.min(image.width, image.height) / clamp(zoom, 1, MAX_ZOOM);
  const centerX = current ? current.x + current.side / 2 : image.width / 2;
  const centerY = current ? current.y + current.side / 2 : image.height / 2;
  return moveTo(image, { x: centerX - side / 2, y: centerY - side / 2, side });
}

/** Potongan di posisi itu, ditahan di tepi gambar. */
export const moveTo = (image: Size, { x, y, side }: Square): Square => ({
  x: clamp(x, 0, image.width - side),
  y: clamp(y, 0, image.height - side),
  side,
});
