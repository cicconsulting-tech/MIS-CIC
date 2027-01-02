import { countDates, datesBetween, weekdayOf, wibInstant } from "./time-zone";

/** Satuan kunci jadwal. Sama dengan `slot_start_at` di ADR-0011. */
export const SLOT_MINUTES = 30;
const SLOT = SLOT_MINUTES * 60 * 1000;
/** Batas pencarian, supaya perhitungannya muat di 10 ms CPU. */
export const MAX_SEARCH_DAYS = 14;

export type Shift = {
  id: string;
  /** Menit sejak 00.00 WIB. */
  startMinute: number;
  endMinute: number;
  /** Bit 0 = Senin sampai bit 6 = Minggu. */
  weekdayMask: number;
  isActive: boolean;
};
export type WeeklyCell = { weekday: number; shiftId: string };
export type DateException = {
  kind: "unavailable" | "available";
  startsOn: string;
  endsOn: string;
  /** `null` berarti sepanjang hari. */
  shiftId: string | null;
};
export type Schedule = {
  weekly: readonly WeeklyCell[];
  /** Hanya yang belum dicabut. */
  exceptions: readonly DateException[];
};

/** `outside`: shift-nya ada, tetapi konsultan tidak membukanya. Hanya bisa dipilih manual. */
export type ShiftState = "inactive" | "closed_date" | "unavailable" | "open" | "outside";

export const runsOn = ({ weekdayMask }: Pick<Shift, "weekdayMask">, weekday: number): boolean =>
  (weekdayMask & (1 << (weekday - 1))) !== 0;
export const weekdaysOf = (mask: number): number[] =>
  [1, 2, 3, 4, 5, 6, 7].filter((weekday) => runsOn({ weekdayMask: mask }, weekday));
export const weekdayMaskOf = (weekdays: readonly number[]): number =>
  weekdays.reduce((mask, weekday) => mask | (1 << (weekday - 1)), 0);

/** Keadaan satu shift pada satu tanggal WIB. Urutannya penting: aturan pertama yang cocok berlaku. */
export function shiftState(
  shift: Shift,
  date: string,
  { weekly, exceptions }: Schedule,
  closedDates: ReadonlySet<string>,
): ShiftState {
  const weekday = weekdayOf(date);
  if (!shift.isActive || !runsOn(shift, weekday)) return "inactive";
  if (closedDates.has(date)) return "closed_date";
  const applies = exceptions.filter(
    ({ startsOn, endsOn, shiftId }) =>
      startsOn <= date && date <= endsOn && (shiftId === null || shiftId === shift.id),
  );
  // Cuti selalu mengalahkan buka khusus.
  if (applies.some(({ kind }) => kind === "unavailable")) return "unavailable";
  if (applies.length > 0) return "open";
  return weekly.some((cell) => cell.weekday === weekday && cell.shiftId === shift.id)
    ? "open"
    : "outside";
}

/** Kotak yang tidak bisa dipakai: shift-nya tidak ada, tidak aktif, atau tidak berlaku di hari itu. */
export function invalidCells(cells: readonly WeeklyCell[], shifts: readonly Shift[]): WeeklyCell[] {
  const active = new Map(
    shifts.filter(({ isActive }) => isActive).map((shift) => [shift.id, shift]),
  );
  return cells.filter(({ weekday, shiftId }) => {
    const shift = active.get(shiftId);
    return !shift || !runsOn(shift, weekday);
  });
}

/** `holdExpiresAt` hanya diisi untuk tawaran yang belum disetujui semua pihak. */
export type BookedSlot = { startsAt: number; holdExpiresAt: number | null };

/** Slot yang benar-benar terpakai. Tawaran yang lewat waktu tidak lagi menahan slotnya. */
export const occupiedSlots = (slots: readonly BookedSlot[], now: number): Set<number> =>
  new Set(
    slots
      .filter(({ holdExpiresAt }) => holdExpiresAt === null || holdExpiresAt > now)
      .map(({ startsAt }) => startsAt),
  );

export type Opening = { startsAt: number; date: string; shiftId: string; isOutside: boolean };

/**
 * Semua waktu mulai yang masih muat untuk sesi sepanjang `durationMinutes`, menurut waktu lalu urutan
 * shift. Shift di luar jadwal hanya disertakan bila diminta, dan ditandai.
 */
export function findOpenings(input: {
  shifts: readonly Shift[];
  schedule: Schedule;
  closedDates: ReadonlySet<string>;
  occupied: ReadonlySet<number>;
  startsOn: string;
  endsOn: string;
  durationMinutes: number;
  now: number;
  includeOutside?: boolean;
}): Opening[] {
  const { shifts, schedule, closedDates, occupied, durationMinutes, now } = input;
  if (durationMinutes <= 0 || durationMinutes % SLOT_MINUTES !== 0)
    throw new RangeError("Lama sesi harus kelipatan 30 menit.");
  // Sebelum daftar tanggalnya dibuat, supaya rentang yang sangat panjang tidak memakan CPU.
  if (countDates(input.startsOn, input.endsOn) > MAX_SEARCH_DAYS)
    throw new RangeError(`Rentang pencarian paling lama ${MAX_SEARCH_DAYS} hari.`);
  const needed = durationMinutes / SLOT_MINUTES;
  const openings: Opening[] = [];
  for (const date of datesBetween(input.startsOn, input.endsOn))
    for (const shift of shifts) {
      const state = shiftState(shift, date, schedule, closedDates);
      if (state !== "open" && !(state === "outside" && input.includeOutside)) continue;
      const last = shift.endMinute - durationMinutes;
      for (let minute = shift.startMinute; minute <= last; minute += SLOT_MINUTES) {
        const startsAt = wibInstant(date, minute);
        if (startsAt <= now) continue;
        let free = 0;
        while (free < needed && !occupied.has(startsAt + free * SLOT)) free += 1;
        if (free === needed)
          openings.push({ startsAt, date, shiftId: shift.id, isOutside: state === "outside" });
      }
    }
  return openings.sort((a, b) => a.startsAt - b.startsAt);
}
