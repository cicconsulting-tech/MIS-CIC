import { importTemplate, OPTION_IMPORT_COLUMNS } from "@cic/contracts";
import { expect, it } from "vitest";
import { previewOptionImport } from "./option-import";

it("menerima nama kelompok seperti di layar, dan menolak yang tidak dikenal di kolomnya", () => {
  const preview = previewOptionImport(
    `${importTemplate(OPTION_IMPORT_COLUMNS)}Bidang Usaha,Kuliner\nexpertise,SDM\nLain,Contoh\nexpertise,`,
  );
  expect(preview).toMatchObject({
    ok: true,
    ready: 2,
    rows: [
      { status: "ready", data: { set: "business_sector", label: "Kuliner" } },
      { status: "ready", data: { set: "expertise", label: "SDM" } },
      { status: "failed", issues: [{ column: "kelompok" }] },
      { status: "failed", issues: [{ column: "nama_pilihan", kind: "required" }] },
    ],
  });
});
