import type { Actor } from "../../../kernel/actor";
import { BusinessRuleError, ForbiddenError } from "../../../kernel/app-error";

export type ProjectType = "assessment" | "engagement";
export type ProjectStatus = "preparation" | "running" | "on_hold" | "completed" | "cancelled";
export type ProjectRole = "lead" | "consultant" | "qa";

/** Kick-off adalah perpindahan pertama ke Berjalan. Selesai dan Dibatalkan adalah akhir. */
const NEXT: Record<ProjectStatus, readonly ProjectStatus[]> = {
  preparation: ["running", "cancelled"],
  running: ["on_hold", "completed", "cancelled"],
  on_hold: ["running", "completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export const nextStatuses = (status: ProjectStatus): ProjectStatus[] => [...NEXT[status]];
export const isClosed = (status: ProjectStatus): boolean => NEXT[status].length === 0;

export function assertOpen(status: ProjectStatus): void {
  if (isClosed(status))
    throw new BusinessRuleError("Proyek ini sudah ditutup, jadi tidak bisa diubah.");
}

export function assertMoves(from: ProjectStatus, to: ProjectStatus): void {
  assertOpen(from);
  if (!NEXT[from].includes(to))
    throw new BusinessRuleError("Status proyek tidak bisa berpindah ke pilihan itu.");
}

/** Pendampingan menunggu syarat administrasinya (Q-55, P6-04). */
export function assertTypeIsOpen(type: ProjectType): void {
  if (type !== "assessment")
    throw new BusinessRuleError("Proyek pendampingan belum bisa dibuat di aplikasi.");
}

/** `all` melihat semua proyek. Cakupan lain hanya yang diikuti, tanpa data kliennya. */
export type Viewer = { scope: "all" } | { scope: "assigned"; userId: string };

export function viewerOf(actor: Actor): Viewer {
  const scope = actor.permissions.get("projects.read");
  if (scope === "all") return { scope };
  if (scope === "assigned") return { scope, userId: actor.userId };
  throw new ForbiddenError("Anda tidak punya izin melihat proyek.");
}

/** Mengelola selalu bersama melihat semuanya; menjadi anggota atau ketua tidak memberi hak ini. */
export const managesProjects = (actor: Actor): boolean =>
  actor.permissions.get("projects.manage") === "all" &&
  actor.permissions.get("projects.read") === "all";

export function assertManagesProjects(actor: Actor): void {
  if (!managesProjects(actor)) throw new ForbiddenError("Anda tidak punya izin mengelola proyek.");
}

/** Memberi akses data klien punya izinnya sendiri; mengelola proyek saja tidak cukup. */
export const delegatesClients = (actor: Actor): boolean =>
  actor.permissions.get("clients.delegate") === "all" &&
  actor.permissions.get("projects.read") === "all";

export function assertDelegates(actor: Actor): void {
  if (!delegatesClients(actor))
    throw new ForbiddenError("Anda tidak punya izin memberi akses data klien.");
}
