import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Bentuk tabel milik modul proyek. Aturan dan trigger-nya ada di migration 0012. */
export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  code: text("code").notNull(),
  type: text("type", { enum: ["assessment", "engagement"] }).notNull(),
  name: text("name").notNull(),
  clientId: text("client_id").notNull(),
  originProjectId: text("origin_project_id"),
  status: text("status", {
    enum: ["preparation", "running", "on_hold", "completed", "cancelled"],
  }).notNull(),
  statusReason: text("status_reason"),
  startsOn: text("starts_on"),
  targetEndsOn: text("target_ends_on"),
  closedAt: integer("closed_at"),
  adminConfirmedBy: text("admin_confirmed_by"),
  adminConfirmedAt: integer("admin_confirmed_at"),
  adminNote: text("admin_note"),
  adminEvidenceRef: text("admin_evidence_ref"),
  idempotencyKey: text("idempotency_key").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
  version: integer("version").notNull(),
});

export const projectMembers = sqliteTable("project_members", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  userId: text("user_id").notNull(),
  projectRole: text("project_role").notNull(),
  addedBy: text("added_by").notNull(),
  joinedAt: integer("joined_at").notNull(),
  leftAt: integer("left_at"),
});
