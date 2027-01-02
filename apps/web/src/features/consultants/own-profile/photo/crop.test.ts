import { describe, expect, it } from "vitest";
import { initialSquare, MAX_ZOOM, moveTo, zoomTo } from "./crop";
import { fileProblem } from "./photo-file";

const WIDE = { width: 800, height: 600 };

describe("potongan persegi", () => {
  it("bermula dari persegi terbesar di tengah", () => {
    expect(initialSquare(WIDE)).toEqual({ x: 100, y: 0, side: 600 });
    expect(initialSquare({ width: 300, height: 900 })).toEqual({ x: 0, y: 300, side: 300 });
  });

  it("memperbesar di titik tengahnya, paling banyak empat kali", () => {
    expect(zoomTo(WIDE, 2, initialSquare(WIDE))).toEqual({ x: 250, y: 150, side: 300 });
    expect(zoomTo(WIDE, 99).side).toBe(600 / MAX_ZOOM);
    expect(zoomTo(WIDE, 0).side).toBe(600);
  });

  it("tidak pernah keluar dari gambar", () => {
    expect(moveTo(WIDE, { x: -50, y: 999, side: 300 })).toEqual({ x: 0, y: 300, side: 300 });
    const corner = moveTo(WIDE, { x: 999, y: 999, side: 150 });
    expect(zoomTo(WIDE, 1, corner)).toEqual({ x: 200, y: 0, side: 600 });
  });
});

it("hanya menerima JPG, PNG, dan WebP sampai 2 MB", () => {
  const size = 2 * 1024 * 1024;
  for (const type of ["image/jpeg", "image/png", "image/webp"])
    expect(fileProblem({ type, size })).toBeNull();
  for (const type of ["image/gif", "image/svg+xml", "application/pdf", ""])
    expect(fileProblem({ type, size: 1 })).toMatch(/JPG, PNG, atau WebP/);
  expect(fileProblem({ type: "image/png", size: size + 1 })).toMatch(/2 MB/);
});
