import { describe, expect, it } from "vitest";
import { datesBetween, localTime, timeZoneOf, weekdayOf, wibInstant } from "./time-zone";

describe("zona waktu", () => {
  it.each([
    ["31", "WIB"],
    ["3273", "WIB"],
    ["62", "WIB"],
    ["5171", "WITA"],
    ["73", "WITA"],
    ["81", "WIT"],
    ["9471", "WIT"],
    [null, "WIB"],
  ])("%s memakai %s", (code, zone) => {
    expect(timeZoneOf(code)).toBe(zone);
  });

  it("saat yang sama tampil berbeda jam di tiga zona", () => {
    const at = wibInstant("2027-01-12", 540);
    expect(new Date(at).toISOString()).toBe("2027-01-12T02:00:00.000Z");
    expect(localTime(at, "WIB")).toEqual({ date: "2027-01-12", weekday: 2, minute: 540 });
    expect(localTime(at, "WITA")).toEqual({ date: "2027-01-12", weekday: 2, minute: 600 });
    expect(localTime(at, "WIT")).toEqual({ date: "2027-01-12", weekday: 2, minute: 660 });
  });

  it("malam WIB sudah hari dan tahun berikutnya di timur", () => {
    const at = wibInstant("2026-12-31", 1350);
    expect(localTime(at, "WIB")).toEqual({ date: "2026-12-31", weekday: 4, minute: 1350 });
    expect(localTime(at, "WITA")).toEqual({ date: "2026-12-31", weekday: 4, minute: 1410 });
    expect(localTime(at, "WIT")).toEqual({ date: "2027-01-01", weekday: 5, minute: 30 });
  });

  it("pagi WIB yang masih kemarin di UTC tetap tanggal WIB", () => {
    const at = wibInstant("2027-03-01", 0);
    expect(new Date(at).toISOString()).toBe("2027-02-28T17:00:00.000Z");
    expect(localTime(at, "WIB")).toEqual({ date: "2027-03-01", weekday: 1, minute: 0 });
  });
});

describe("tanggal kalender", () => {
  it("Senin 1 sampai Minggu 7", () => {
    expect(datesBetween("2027-01-04", "2027-01-10").map(weekdayOf)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("melewati bulan, tahun, dan tahun kabisat", () => {
    expect(datesBetween("2026-12-31", "2027-01-01")).toEqual(["2026-12-31", "2027-01-01"]);
    expect(datesBetween("2028-02-28", "2028-03-01")).toEqual([
      "2028-02-28",
      "2028-02-29",
      "2028-03-01",
    ]);
    expect(datesBetween("2027-01-02", "2027-01-01")).toEqual([]);
  });
});
