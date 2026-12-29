import type { LandingFigure, LandingFigureKey, LandingStatistics } from "./landing.types";

/**
 * Angka publik halaman biasa. Semuanya kosong sampai pemilik proyek menyetujui angka dan
 * definisinya; mengisi satu angka di sini langsung menampilkannya di Hero dan Dampak.
 */
export const publicStatistics: LandingStatistics = {
  businesses: null,
  projects: null,
  consultants: null,
  provinces: null,
};

const labels: Record<LandingFigureKey, string> = {
  businesses: "Usaha didampingi",
  projects: "Proyek pendampingan",
  consultants: "Konsultan",
  provinces: "Provinsi jangkauan",
};

export const impactFigures = ["businesses", "projects", "consultants", "provinces"] as const;
export const heroFigures = ["businesses", "consultants", "provinces"] as const;

/** Hanya angka yang sudah ada, menurut urutan `keys`. Daftar kosong berarti bagiannya tidak tampil. */
export function landingFigures(
  statistics: LandingStatistics,
  keys: readonly LandingFigureKey[],
): LandingFigure[] {
  return keys.flatMap((key) => {
    const value = statistics[key];
    return value === null ? [] : [{ key, value, label: labels[key] }];
  });
}
