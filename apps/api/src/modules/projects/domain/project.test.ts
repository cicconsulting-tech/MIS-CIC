import type { Permission, Scope } from "@cic/contracts";
import { describe, expect, it } from "vitest";
import {
  assertMoves,
  assertOpen,
  assertTypeIsOpen,
  managesProjects,
  nextStatuses,
  type ProjectStatus,
  viewerOf,
} from "./project";

const actor = (permissions: [Permission, Scope][]) => ({
  userId: "u1",
  name: "Contoh",
  permissions: new Map(permissions),
});
const STATUSES: ProjectStatus[] = ["preparation", "running", "on_hold", "completed", "cancelled"];
const ALLOWED = [
  "preparation>running",
  "preparation>cancelled",
  "running>on_hold",
  "running>completed",
  "running>cancelled",
  "on_hold>running",
  "on_hold>completed",
  "on_hold>cancelled",
];

describe("status proyek", () => {
  it.each(STATUSES.flatMap((from) => STATUSES.map((to) => [from, to] as const)))(
    "%s ke %s",
    (from, to) => {
      const move = () => assertMoves(from, to);
      if (ALLOWED.includes(`${from}>${to}`)) expect(move).not.toThrow();
      else expect(move).toThrow();
      expect(nextStatuses(from).includes(to)).toBe(ALLOWED.includes(`${from}>${to}`));
    },
  );

  it("yang sudah ditutup tidak bisa diubah", () => {
    expect(() => assertOpen("completed")).toThrow(/sudah ditutup/);
    expect(() => assertOpen("cancelled")).toThrow(/sudah ditutup/);
    expect(() => assertOpen("on_hold")).not.toThrow();
  });

  it("pendampingan belum bisa dibuat", () => {
    expect(() => assertTypeIsOpen("engagement")).toThrow();
    expect(() => assertTypeIsOpen("assessment")).not.toThrow();
  });
});

describe("cakupan proyek", () => {
  it("assigned terikat pada orangnya, dan cakupan lain ditolak", () => {
    expect(viewerOf(actor([["projects.read", "all"]]))).toEqual({ scope: "all" });
    expect(viewerOf(actor([["projects.read", "assigned"]]))).toEqual({
      scope: "assigned",
      userId: "u1",
    });
    for (const scope of ["province", "own"] as const)
      expect(() => viewerOf(actor([["projects.read", scope]]))).toThrow();
    expect(() => viewerOf(actor([]))).toThrow();
  });

  it("mengelola butuh keduanya dengan cakupan all", () => {
    const manages = (read: Scope, manage: Scope) =>
      managesProjects(
        actor([
          ["projects.read", read],
          ["projects.manage", manage],
        ]),
      );
    expect(manages("all", "all")).toBe(true);
    expect(manages("assigned", "all")).toBe(false);
    expect(manages("all", "assigned")).toBe(false);
  });
});
