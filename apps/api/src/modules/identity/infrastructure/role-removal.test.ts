import { expect, it } from "vitest";

declare global {
  interface ImportMeta {
    glob(pattern: string[], options: object): Record<string, string>;
  }
}

it("peran hanya dihapus D1UserRepository, yang mencabut delegasinya di batch yang sama", () => {
  const sources = import.meta.glob(["/src/**/*.ts", "!/src/**/*.test.ts"], {
    query: "?raw",
    import: "default",
    eager: true,
  });
  const removes = /delete\(userRoles\)|(?:DELETE\s+FROM|UPDATE|REPLACE\s+INTO)\s+user_roles/i;
  expect(Object.keys(sources).length).toBeGreaterThan(100);
  expect(Object.keys(sources).filter((path) => removes.test(sources[path] ?? ""))).toEqual([
    "/src/modules/identity/infrastructure/d1-user-repository.ts",
  ]);
});
