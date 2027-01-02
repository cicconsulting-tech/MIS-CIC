import { PROGRAM_LIMIT } from "@cic/contracts";
import { beforeAll, expect, it } from "vitest";
import { errorOf, prepareClients, request } from "./client-api";
import { sql } from "./client-fixtures";

// Berkas tersendiri: layanan tidak bisa dihapus, jadi test lain tidak boleh ikut penuh.
const add = (name: string) =>
  request("super-admin", "POST", "/programs", {
    name,
    summary: "",
    icon: "store",
    isPublic: false,
    isRequestable: false,
  });
const count = (table: "programs" | "audit_logs", where = "1") =>
  sql(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).first<number>("n");

beforeAll(prepareClients);

it("dua penambahan bersamaan saat sudah ada 99 layanan: satu tersimpan", async () => {
  await sql(
    `WITH RECURSIVE n(i) AS (SELECT 1 + (SELECT COUNT(*) FROM programs) UNION ALL
       SELECT i + 1 FROM n WHERE i < ?)
     INSERT INTO programs (id, key, name, is_requestable, is_active, sort_order)
     SELECT 'isi-' || i, 'isi_' || i, 'Isi ' || i, 0, i % 2, 100 + i FROM n`,
    PROGRAM_LIMIT - 1,
  ).run();
  expect(await count("programs")).toBe(PROGRAM_LIMIT - 1);

  const responses = await Promise.all([add("Layanan Satu"), add("Layanan Dua")]);
  expect(responses.map(({ status }) => status).sort()).toEqual([201, 422]);
  const rejected = responses.find(({ status }) => status === 422) as Response;
  expect((await errorOf(rejected)).code).toBe("BUSINESS_RULE");
  expect(await count("programs")).toBe(PROGRAM_LIMIT);
  // Yang ditolak juga tidak meninggalkan catatan audit.
  expect(await count("audit_logs", "action = 'program.created'")).toBe(1);

  expect((await add("Layanan Tiga")).status).toBe(422);
  expect(await count("programs")).toBe(PROGRAM_LIMIT);
});
