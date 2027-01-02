import { z } from "zod";
import { visibleText } from "./text";

/** Hari menurut ISO: 1 = Senin sampai 7 = Minggu, dihitung dalam WIB. */
export const weekdaySchema = z.number().int().min(1).max(7);
export type Weekday = z.infer<typeof weekdaySchema>;

/** Zona untuk tampilan. Shift, hari, dan tanggal selalu dihitung dalam WIB. */
export const indonesianTimeZoneSchema = z.enum(["WIB", "WITA", "WIT"]);
export type IndonesianTimeZone = z.infer<typeof indonesianTimeZoneSchema>;

const id = z.string().min(1).max(64);
const day = z.iso.date("Tulis tanggal dengan format YYYY-MM-DD.");
const halfHour = (min: number, max: number) =>
  z.number().int().min(min).max(max).multipleOf(30, "Jam harus kelipatan 30 menit.");
const isUnique = (values: readonly unknown[]) => new Set(values).size === values.length;
const weekdays = z
  .array(weekdaySchema)
  .min(1, "Pilih minimal satu hari.")
  .max(7)
  .refine(isUnique, "Hari tidak boleh berulang.");

/** Menit dihitung dari 00.00 WIB. */
export const consultationShiftSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  startMinute: z.number().int(),
  endMinute: z.number().int(),
  weekdays: z.array(weekdaySchema),
  isActive: z.boolean(),
  version: z.number().int(),
});
export type ConsultationShift = z.infer<typeof consultationShiftSchema>;

export const createShiftSchema = z
  .strictObject({
    name: visibleText(2, 40, "Isi nama shift."),
    startMinute: halfHour(0, 1410),
    endMinute: halfHour(30, 1440),
    weekdays,
  })
  .refine(({ startMinute, endMinute }) => endMinute > startMinute, {
    path: ["endMinute"],
    message: "Jam selesai harus sesudah jam mulai.",
  });
export type CreateShift = z.infer<typeof createShiftSchema>;

/** Jamnya tidak bisa diubah: nonaktifkan, lalu buat shift baru. */
export const updateShiftSchema = z
  .strictObject({
    version: z.number().int().min(1),
    name: visibleText(2, 40, "Isi nama shift.").optional(),
    weekdays: weekdays.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    ({ name, weekdays, isActive }) =>
      name !== undefined || weekdays !== undefined || isActive !== undefined,
    "Tidak ada yang diubah.",
  );
export type UpdateShift = z.infer<typeof updateShiftSchema>;

/** Satu kotak di kisi jadwal mingguan. */
export const shiftCellSchema = z.strictObject({ weekday: weekdaySchema, shiftId: id });
export type ShiftCell = z.infer<typeof shiftCellSchema>;
const cells = z
  .array(shiftCellSchema)
  .max(200)
  .refine(
    (values) => isUnique(values.map(({ weekday, shiftId }) => `${weekday}:${shiftId}`)),
    "Hari dan shift yang sama tidak boleh berulang.",
  );

/** Mengganti seluruh jadwal. `version` 0 berarti jadwalnya belum pernah diisi. */
export const updateWeeklyScheduleSchema = z.strictObject({
  version: z.number().int().min(0),
  cells,
});
export type UpdateWeeklySchedule = z.infer<typeof updateWeeklyScheduleSchema>;

export const dateExceptionKindSchema = z.enum(["unavailable", "available"]);
export type DateExceptionKind = z.infer<typeof dateExceptionKindSchema>;

const YEAR = 366 * 24 * 60 * 60 * 1000;
/** Tanpa alasan: alasan cuti bisa bersifat pribadi. `shiftId` kosong berarti sepanjang hari. */
export const createDateExceptionSchema = z
  .strictObject({
    kind: dateExceptionKindSchema,
    startsOn: day,
    endsOn: day,
    shiftId: id.optional(),
  })
  .refine(({ startsOn, endsOn }) => endsOn >= startsOn, {
    path: ["endsOn"],
    message: "Tanggal selesai tidak boleh sebelum tanggal mulai.",
  })
  .refine(({ startsOn, endsOn }) => !(Date.parse(endsOn) - Date.parse(startsOn) > YEAR), {
    path: ["endsOn"],
    message: "Paling lama satu tahun.",
  });
export type CreateDateException = z.infer<typeof createDateExceptionSchema>;

export const dateExceptionSchema = z.strictObject({
  id: z.string(),
  kind: dateExceptionKindSchema,
  startsOn: z.string(),
  endsOn: z.string(),
  shiftId: z.string().nullable(),
});
export type DateException = z.infer<typeof dateExceptionSchema>;

export const myAvailabilityResponseSchema = z.strictObject({
  data: z.strictObject({
    version: z.number().int(),
    timeZone: indonesianTimeZoneSchema,
    weekly: z.array(shiftCellSchema),
    exceptions: z.array(dateExceptionSchema),
    shifts: z.array(consultationShiftSchema),
  }),
});
export type MyAvailabilityResponse = z.infer<typeof myAvailabilityResponseSchema>;

export const closedDateSchema = z.strictObject({
  closedOn: day,
  label: visibleText(2, 80, "Isi keterangan tanggal tutup."),
});
export type ClosedDate = z.infer<typeof closedDateSchema>;

export const schedulingSettingsSchema = z.strictObject({
  offerHoldHours: z.number().int().min(1).max(168),
  version: z.number().int().min(1),
});
export type SchedulingSettings = z.infer<typeof schedulingSettingsSchema>;
