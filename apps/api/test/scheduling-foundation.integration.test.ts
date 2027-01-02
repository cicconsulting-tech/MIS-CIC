import { env } from "cloudflare:workers";
import {
  createDateExceptionSchema,
  createShiftSchema,
  permissionSchema,
  updateShiftSchema,
  updateWeeklyScheduleSchema,
} from "@cic/contracts";
import { getTableColumns, getTableName } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { timeZoneOf } from "../src/modules/scheduling/domain/time-zone";
import * as schema from "../src/modules/scheduling/infrastructure/scheduling.schema";
import { sql } from "./client-fixtures";
import { addUser } from "./fixtures";

beforeAll(async () => {
  await addUser({ id: "pembuat" });
  await addUser({ id: "kon" });
  await env.DB.batch([
    sql(`INSERT INTO master_options (id, set_key, code, label, created_at, updated_at)
      VALUES ('asal', 'class_origin', 'asal', 'Asal', 1, 1), ('angkatan', 'batch', 'angkatan', 'Angkatan', 1, 1)`),
    sql(`INSERT INTO consultants (id, code, user_id, nickname, gender, city_code, class_origin_option_id,
        cohort_option_id, joined_on, availability_confirmed_at, created_at, updated_at)
      VALUES ('k1', 'CIC-K-9001', 'kon', 'Contoh', 'male', '3201', 'asal', 'angkatan', '2026-01-01', 1, 1, 1)`),
    sql(
      "INSERT INTO consultant_schedules (consultant_id, updated_by, updated_at) VALUES ('k1', 'kon', 1)",
    ),
  ]);
});

const addCell = (weekday: number, shift: string, consultant = "k1") =>
  sql("INSERT INTO consultant_weekly_shifts VALUES (?, ?, ?)", consultant, weekday, shift).run();
const addException = (
  kind: string,
  startsOn: string,
  endsOn: string,
  shift: string | null = null,
) =>
  sql(
    `INSERT INTO consultant_date_exceptions
       (id, consultant_id, kind, starts_on, ends_on, shift_id, created_by, created_at)
     VALUES ('c1', 'k1', ?, ?, ?, ?, 'kon', 1)`,
    kind,
    startsOn,
    endsOn,
    shift,
  ).run();

describe("izin", () => {
  it("tidak ada peran, termasuk Super Admin, yang mendapat izin penjadwalan", async () => {
    const keys = permissionSchema.options.filter(
      (key) => key.startsWith("scheduling.") || key === "portal.schedule",
    );
    expect(keys).toHaveLength(7);
    const { results } = await sql(
      `SELECT role_id FROM role_permissions
       WHERE permission_key LIKE 'scheduling.%' OR permission_key = 'portal.schedule'`,
    ).all();
    expect(results).toEqual([]);
  });
});

describe("isi awal", () => {
  it("lima shift 2 jam, 07.00 sampai 17.00 WIB, dan tawaran 48 jam", async () => {
    const { results } = await sql(
      "SELECT start_minute, end_minute, weekday_mask, is_active FROM consultation_shifts ORDER BY sort_order",
    ).all();
    expect(results).toEqual(
      [420, 540, 660, 780, 900].map((start) => ({
        start_minute: start,
        end_minute: start + 120,
        weekday_mask: 127,
        is_active: 1,
      })),
    );
    expect(await sql("SELECT offer_hold_hours FROM scheduling_settings").first()).toEqual({
      offer_hold_hours: 48,
    });
  });

  it("setiap provinsi punya zona waktu yang benar", async () => {
    const { results } = await sql("SELECT code, name FROM provinces").all<{
      code: string;
      name: string;
    }>();
    const inZone = (zone: string) =>
      results.filter(({ code }) => timeZoneOf(code) === zone).map(({ name }) => name);
    expect(results).toHaveLength(38);
    expect(inZone("WITA").sort()).toEqual([
      "Bali",
      "Gorontalo",
      "Kalimantan Selatan",
      "Kalimantan Timur",
      "Kalimantan Utara",
      "Nusa Tenggara Barat",
      "Nusa Tenggara Timur",
      "Sulawesi Barat",
      "Sulawesi Selatan",
      "Sulawesi Tengah",
      "Sulawesi Tenggara",
      "Sulawesi Utara",
    ]);
    expect(inZone("WIT").sort()).toEqual([
      "Maluku",
      "Maluku Utara",
      "Papua",
      "Papua Barat",
      "Papua Barat Daya",
      "Papua Pegunungan",
      "Papua Selatan",
      "Papua Tengah",
    ]);
  });
});

describe("yang dijaga database", () => {
  it("jam shift tidak bisa diubah, tetapi hari, nama, dan status bisa", async () => {
    const update = (set: string) =>
      sql(`UPDATE consultation_shifts SET ${set} WHERE id = 'shift-3'`).run();
    await expect(update("start_minute = 690")).rejects.toThrow(/shift_hours_are_fixed/);
    await expect(update("end_minute = 750")).rejects.toThrow(/shift_hours_are_fixed/);
    await update("weekday_mask = 111, name = 'Siang', is_active = 0");
    await expect(update("weekday_mask = 0")).rejects.toThrow(/CHECK/);
    await expect(update("weekday_mask = 128")).rejects.toThrow(/CHECK/);
  });

  it("kotak mingguan: tanpa ganda, hari sah, dan shift serta jadwalnya harus ada", async () => {
    await addCell(2, "shift-2");
    await expect(addCell(2, "shift-2")).rejects.toThrow(/UNIQUE/);
    await expect(addCell(0, "shift-2")).rejects.toThrow(/CHECK/);
    await expect(addCell(8, "shift-2")).rejects.toThrow(/CHECK/);
    await expect(addCell(3, "asing")).rejects.toThrow(/FOREIGN KEY/);
    await expect(addCell(3, "shift-2", "asing")).rejects.toThrow(/FOREIGN KEY/);
  });

  it("pengecualian: rentang, jenis, dan bentuk tanggal", async () => {
    await expect(addException("unavailable", "2027-01-02", "2027-01-01")).rejects.toThrow(/CHECK/);
    await expect(addException("sakit", "2027-01-01", "2027-01-01")).rejects.toThrow(/CHECK/);
    await expect(addException("available", "1 Januari", "2027-01-01")).rejects.toThrow(/CHECK/);
    await expect(addException("available", "2027-01-01", "2027-01-01", "asing")).rejects.toThrow(
      /FOREIGN KEY/,
    );
    await addException("unavailable", "2026-12-31", "2027-01-01");
  });

  it("setelan selalu satu baris, 1 sampai 168 jam", async () => {
    await expect(sql("INSERT INTO scheduling_settings (id) VALUES (2)").run()).rejects.toThrow(
      /CHECK/,
    );
    for (const hours of [0, 169])
      await expect(
        sql("UPDATE scheduling_settings SET offer_hold_hours = ?", hours).run(),
      ).rejects.toThrow(/CHECK/);
  });

  it("pembacaan pengecualian aktif memakai index", async () => {
    const { results } = await sql(
      `EXPLAIN QUERY PLAN SELECT kind FROM consultant_date_exceptions
       WHERE consultant_id = ? AND ends_on >= ? AND revoked_at IS NULL`,
      "k1",
      "2027-01-01",
    ).all<{ detail: string }>();
    expect(results.map(({ detail }) => detail).join()).toMatch(
      /SEARCH .*ix_date_exceptions_consultant/,
    );
  });
});

it("kolom di kode sama dengan di database", async () => {
  for (const table of Object.values(schema)) {
    const { results } = await sql(
      "SELECT name FROM pragma_table_info(?)",
      getTableName(table),
    ).all<{ name: string }>();
    const columns = Object.values(getTableColumns(table)).map(({ name }) => name);
    expect(columns.sort()).toEqual(results.map(({ name }) => name).sort());
  }
});

describe("kontrak", () => {
  const passes = (
    target: { safeParse: (value: unknown) => { success: boolean } },
    value: unknown,
  ) => target.safeParse(value).success;

  it("shift: kelipatan 30 menit, berurutan, dan hari tidak berulang", () => {
    const shift = { name: "Malam", startMinute: 1140, endMinute: 1260, weekdays: [1, 2] };
    expect(passes(createShiftSchema, shift)).toBe(true);
    for (const wrong of [
      { startMinute: 1145 },
      { endMinute: 1140 },
      { weekdays: [] },
      { weekdays: [1, 1] },
      { weekdays: [8] },
      { asing: 1 },
    ])
      expect(passes(createShiftSchema, { ...shift, ...wrong })).toBe(false);
    expect(passes(updateShiftSchema, { version: 1, isActive: false })).toBe(true);
    expect(passes(updateShiftSchema, { version: 1 })).toBe(false);
    expect(passes(updateShiftSchema, { version: 1, startMinute: 0 })).toBe(false);
  });

  it("jadwal mingguan: kosong boleh, kotak ganda tidak", () => {
    const cell = { weekday: 2, shiftId: "shift-2" };
    expect(passes(updateWeeklyScheduleSchema, { version: 0, cells: [] })).toBe(true);
    expect(passes(updateWeeklyScheduleSchema, { version: 1, cells: [cell, cell] })).toBe(false);
  });

  it("cuti: tanggal sungguhan, berurutan, paling lama satu tahun, tanpa alasan", () => {
    const leave = { kind: "unavailable", startsOn: "2027-01-20", endsOn: "2027-01-22" };
    expect(passes(createDateExceptionSchema, leave)).toBe(true);
    for (const wrong of [
      { startsOn: "2027-02-30", endsOn: "2027-03-01" },
      { endsOn: "2027-01-19" },
      { endsOn: "2028-02-01" },
      { reason: "sakit" },
    ])
      expect(passes(createDateExceptionSchema, { ...leave, ...wrong })).toBe(false);
  });
});
