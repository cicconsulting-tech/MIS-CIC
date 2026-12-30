import { importTemplate, MEMBER_IMPORT_COLUMNS } from "@cic/contracts";
import { expect, it } from "vitest";
import { previewMemberImport } from "./member-import";

it("hanya menerima nama dan email yang sah, tanpa pengulangan", () => {
  const rows = ["Ani Contoh,ani@contoh.test", "Budi,bukan-email", "Ani,ANI@contoh.test"];
  expect(
    previewMemberImport(`${importTemplate(MEMBER_IMPORT_COLUMNS)}${rows.join("\n")}`),
  ).toMatchObject({
    ok: true,
    ready: 1,
    rows: [
      { status: "ready", data: { name: "Ani Contoh", email: "ani@contoh.test" } },
      { status: "failed", issues: [{ column: "email", kind: "invalid" }] },
      { status: "failed", issues: [{ column: "email", kind: "duplicate" }] },
    ],
  });
});
