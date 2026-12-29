import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Layanan yang bisa diajukan member. Aturannya ada di migration 0015. */
export const programs = sqliteTable("programs", {
  id: text("id").primaryKey(),
  key: text("key").notNull(),
  name: text("name").notNull(),
  isRequestable: integer("is_requestable", { mode: "boolean" }).notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull(),
  sortOrder: integer("sort_order").notNull(),
});
