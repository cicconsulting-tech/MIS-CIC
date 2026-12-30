import type { BulkOperation } from "@cic/contracts";
import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { openApp, signedIn } from "../../../test/render-app";

let opened: BulkOperation;
vi.mock("@/lib/import/use-bulk-operation", () => ({
  useBulkOperation: (operation: BulkOperation) => operation === opened,
}));

const permissions = [
  "consultants.read",
  "consultants.manage",
  "consultants.private.read",
  "consultants.export",
];

it.each([
  ["import", "Impor CSV", "Ekspor CSV"],
  ["export", "Ekspor CSV", "Impor CSV"],
] as const)("bila hanya %s terbuka, tombol lainnya tidak ada", async (operation, shown, hidden) => {
  opened = operation;
  openApp("/app/konsultan", {
    ...signedIn(...permissions),
    "GET /api/v1/consultants/filter-options": () =>
      Response.json({ data: { classOrigins: [], expertise: [] } }),
    "GET /api/v1/consultants": () =>
      Response.json({ data: [], meta: { page: 1, pageSize: 10, total: 0 } }),
  });
  expect(await screen.findByRole("button", { name: shown })).toBeTruthy();
  expect(screen.queryByRole("button", { name: hidden })).toBeNull();
});
