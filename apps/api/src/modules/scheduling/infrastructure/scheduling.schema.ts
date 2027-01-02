import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Bentuk tabel jadwal konsultan. Aturan dan trigger-nya ada di migration 0017. */
export const consultationShifts = sqliteTable("consultation_shifts", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  startMinute: integer("start_minute").notNull(),
  endMinute: integer("end_minute").notNull(),
  weekdayMask: integer("weekday_mask").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull(),
  sortOrder: integer("sort_order").notNull(),
  updatedAt: integer("updated_at").notNull(),
  version: integer("version").notNull(),
});

export const consultantSchedules = sqliteTable("consultant_schedules", {
  consultantId: text("consultant_id").primaryKey(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: integer("updated_at").notNull(),
  version: integer("version").notNull(),
});

export const consultantWeeklyShifts = sqliteTable("consultant_weekly_shifts", {
  consultantId: text("consultant_id").notNull(),
  weekday: integer("weekday").notNull(),
  shiftId: text("shift_id").notNull(),
});

export const consultantDateExceptions = sqliteTable("consultant_date_exceptions", {
  id: text("id").primaryKey(),
  consultantId: text("consultant_id").notNull(),
  kind: text("kind", { enum: ["unavailable", "available"] }).notNull(),
  startsOn: text("starts_on").notNull(),
  endsOn: text("ends_on").notNull(),
  shiftId: text("shift_id"),
  createdBy: text("created_by").notNull(),
  createdAt: integer("created_at").notNull(),
  revokedAt: integer("revoked_at"),
});

export const schedulingClosedDates = sqliteTable("scheduling_closed_dates", {
  closedOn: text("closed_on").primaryKey(),
  label: text("label").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const schedulingSettings = sqliteTable("scheduling_settings", {
  id: integer("id").primaryKey(),
  offerHoldHours: integer("offer_hold_hours").notNull(),
  updatedBy: text("updated_by"),
  updatedAt: integer("updated_at").notNull(),
  version: integer("version").notNull(),
});
