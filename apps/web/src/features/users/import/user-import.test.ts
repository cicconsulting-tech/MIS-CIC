import { importTemplate, USER_IMPORT_COLUMNS } from "@cic/contracts";
import { expect, it } from "vitest";
import { previewUserImport } from "./user-import";

it("membaca nama peran di layar, dan menolak Super Admin, Konsultan, serta email berulang", () => {
  const rows = [
    "Ani,ani@contoh.test,Manajemen; QA",
    "Budi,budi@contoh.test,Super Admin",
    "Cici,cici@contoh.test,Konsultan",
    "Ani Lagi,ANI@contoh.test,QA",
    "Dedi,dedi@contoh.test,",
  ];
  expect(
    previewUserImport(`${importTemplate(USER_IMPORT_COLUMNS)}${rows.join("\n")}`),
  ).toMatchObject({
    ok: true,
    ready: 1,
    rows: [
      { status: "ready", data: { roles: ["management", "qa"] } },
      { status: "failed", issues: [{ column: "peran" }] },
      { status: "failed", issues: [{ column: "peran" }] },
      { status: "failed", issues: [{ column: "email", kind: "duplicate" }] },
      { status: "failed", issues: [{ column: "peran", kind: "required" }] },
    ],
  });
});
