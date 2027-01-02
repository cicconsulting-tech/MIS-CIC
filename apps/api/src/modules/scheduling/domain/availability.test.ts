import { describe, expect, it } from "vitest";
import {
  type DateException,
  findOpenings,
  invalidCells,
  occupiedSlots,
  type Schedule,
  type Shift,
  shiftState,
  weekdayMaskOf,
  weekdaysOf,
} from "./availability";
import { wibInstant } from "./time-zone";

const shift = (id: string, startMinute: number, changes: Partial<Shift> = {}): Shift => ({
  id,
  startMinute,
  endMinute: startMinute + 120,
  weekdayMask: 127,
  isActive: true,
  ...changes,
});
const s2 = shift("s2", 540);
const s4 = shift("s4", 780);
const TUESDAY = "2027-01-12";
const SUNDAY = "2027-01-17";
const weekly = [{ weekday: 2, shiftId: "s2" }];
const exception = (kind: DateException["kind"], changes: Partial<DateException> = {}) => ({
  kind,
  startsOn: TUESDAY,
  endsOn: TUESDAY,
  shiftId: null,
  ...changes,
});
const state = (
  target: Shift,
  date: string,
  exceptions: DateException[] = [],
  closed: string[] = [],
  cells: Schedule["weekly"] = weekly,
) => shiftState(target, date, { weekly: cells, exceptions }, new Set(closed));

describe("keadaan satu shift", () => {
  it("terbuka menurut jadwal mingguan, selain itu di luar jadwal", () => {
    expect(state(s2, TUESDAY)).toBe("open");
    expect(state(s4, TUESDAY)).toBe("outside");
    expect(state(s2, "2027-01-13")).toBe("outside");
    expect(state(s2, TUESDAY, [], [], [])).toBe("outside");
  });

  it("shift tidak aktif atau tidak berlaku di hari itu mengalahkan semuanya", () => {
    const open = [exception("available")];
    expect(state({ ...s2, isActive: false }, TUESDAY, open)).toBe("inactive");
    expect(state({ ...s2, weekdayMask: 127 & ~2 }, TUESDAY, open)).toBe("inactive");
  });

  it("tanggal tutup mengalahkan buka khusus dan jadwal mingguan", () => {
    expect(state(s2, TUESDAY, [exception("available")], [TUESDAY])).toBe("closed_date");
  });

  it("cuti mengalahkan buka khusus, apa pun urutannya", () => {
    const leave = exception("unavailable", { shiftId: "s2" });
    const open = exception("available");
    expect(state(s2, TUESDAY, [leave, open])).toBe("unavailable");
    expect(state(s2, TUESDAY, [open, leave])).toBe("unavailable");
    expect(state(s4, TUESDAY, [open, leave])).toBe("open");
  });

  it("buka khusus membuka shift di luar jadwal, hanya shift yang disebut", () => {
    const open = [exception("available", { shiftId: "s4" })];
    expect(state(s4, TUESDAY, open)).toBe("open");
    expect(state(s4, TUESDAY, [exception("available", { shiftId: "lain" })])).toBe("outside");
  });

  it("tanggal awal dan akhir cuti termasuk, sehari di luarnya tidak", () => {
    const daily = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, shiftId: "s2" }));
    const leave = [exception("unavailable", { startsOn: "2026-12-31", endsOn: "2027-01-02" })];
    const found = ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"];
    expect(found.map((date) => state(s2, date, leave, [], daily))).toEqual([
      "open",
      "unavailable",
      "unavailable",
      "unavailable",
      "open",
    ]);
  });
});

describe("hari berlakunya shift", () => {
  it("mask dan daftar hari saling berbalik", () => {
    expect(weekdaysOf(127)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(weekdayMaskOf([1, 7])).toBe(65);
    for (let mask = 1; mask <= 127; mask += 1) expect(weekdayMaskOf(weekdaysOf(mask))).toBe(mask);
  });

  it("kotak jadwal yang tidak bisa dipakai ditemukan", () => {
    const withoutFriday = shift("s3", 660, { weekdayMask: 127 & ~16 });
    const off = shift("mati", 900, { isActive: false });
    const cells = [
      { weekday: 4, shiftId: "s3" },
      { weekday: 5, shiftId: "s3" },
      { weekday: 1, shiftId: "mati" },
      { weekday: 1, shiftId: "asing" },
    ];
    expect(invalidCells(cells, [withoutFriday, off])).toEqual(cells.slice(1));
  });
});

describe("waktu kosong", () => {
  const at = (minute: number, date = TUESDAY) => wibInstant(date, minute);
  const find = (changes: Partial<Parameters<typeof findOpenings>[0]> = {}) =>
    findOpenings({
      shifts: [s2, s4],
      schedule: { weekly, exceptions: [] },
      closedDates: new Set(),
      occupied: new Set(),
      startsOn: TUESDAY,
      endsOn: SUNDAY,
      durationMinutes: 60,
      now: 0,
      ...changes,
    });
  const minutes = (openings: ReturnType<typeof find>) =>
    openings.map(({ startsAt }) => (startsAt - at(0)) / 60_000);

  it("semua waktu mulai yang muat di dalam shift, tidak melewati ujungnya", () => {
    expect(minutes(find())).toEqual([540, 570, 600]);
    expect(minutes(find({ durationMinutes: 30 }))).toEqual([540, 570, 600, 630]);
    expect(minutes(find({ durationMinutes: 120 }))).toEqual([540]);
    expect(find({ durationMinutes: 150 })).toEqual([]);
  });

  it("slot terpakai memotong sisa yang berurutan", () => {
    expect(minutes(find({ occupied: new Set([at(570)]) }))).toEqual([600]);
    expect(find({ occupied: new Set([at(570)]), durationMinutes: 90 })).toEqual([]);
    expect(find({ occupied: new Set([at(570), at(630)]) })).toEqual([]);
  });

  it("tawaran lewat waktu tidak menahan slot; yang tepat habis juga tidak", () => {
    const slots = [
      { startsAt: 1, holdExpiresAt: null },
      { startsAt: 2, holdExpiresAt: 99 },
      { startsAt: 3, holdExpiresAt: 100 },
      { startsAt: 4, holdExpiresAt: 101 },
    ];
    expect([...occupiedSlots(slots, 100)]).toEqual([1, 4]);
  });

  it("waktu yang sudah lewat atau tepat sekarang tidak ditawarkan", () => {
    expect(minutes(find({ now: at(570) }))).toEqual([600]);
  });

  it("di luar jadwal hanya bila diminta, dan ditandai", () => {
    const found = find({ includeOutside: true, endsOn: TUESDAY, durationMinutes: 120 });
    expect(found.map(({ shiftId, isOutside }) => [shiftId, isOutside])).toEqual([
      ["s2", false],
      ["s4", true],
    ]);
  });

  it("cuti dan tanggal tutup tidak bisa dilewati walau di luar jadwal diminta", () => {
    const leave = { weekly, exceptions: [exception("unavailable")] };
    expect(find({ includeOutside: true, endsOn: TUESDAY, schedule: leave })).toEqual([]);
    const closedDates = new Set([TUESDAY]);
    expect(find({ includeOutside: true, endsOn: TUESDAY, closedDates })).toEqual([]);
  });

  it("urut menurut waktu walau urutan shift tidak", () => {
    const cells = [...weekly, { weekday: 2, shiftId: "s4" }];
    const found = find({ shifts: [s4, s2], schedule: { weekly: cells, exceptions: [] } });
    expect(minutes(found)).toEqual([540, 570, 600, 780, 810, 840]);
  });

  it("rentang paling lama 14 hari, kedua ujungnya termasuk", () => {
    expect(minutes(find({ endsOn: "2027-01-25" }))).toHaveLength(6);
    expect(() => find({ endsOn: "2027-01-26" })).toThrow(RangeError);
    expect(find({ endsOn: "2027-01-11" })).toEqual([]);
  });

  it("menolak lama sesi yang bukan kelipatan 30 menit", () => {
    expect(() => find({ durationMinutes: 45 })).toThrow(RangeError);
    expect(() => find({ durationMinutes: 0 })).toThrow(RangeError);
  });
});
