import type { Permission, Scope } from "@cic/contracts";
import { describe, expect, it, vi } from "vitest";
import type { Actor } from "../../../kernel/actor";
import { createSummarizeClients } from "./client-summary";
import type { ClientSummaryReader } from "./ports";

const actor = (grants: Partial<Record<Permission, Scope>>): Actor => ({
  userId: "saya",
  name: "Saya",
  permissions: new Map(Object.entries(grants) as [Permission, Scope][]),
});
const setup = (at: string) => {
  const load = vi.fn<ClientSummaryReader["load"]>(async () => ({
    clients: {
      newThisWeek: 1,
      agreement: { reached: 0, total: 3 },
      stages: [
        { key: "lead_in", label: "Lead masuk", total: 2 },
        { key: "lost", label: "Tidak lanjut", total: 1 },
      ],
    },
  }));
  return {
    load,
    summarize: createSummarizeClients({ summary: { load }, now: () => Date.parse(at) }),
  };
};
const NOON = "2026-12-28T05:00:00Z";

describe("ringkasan klien", () => {
  it("tanggal follow up berganti tepat pukul 00.00 WIB, bukan UTC", async () => {
    const reader = actor({ "clients.read": "all", "clients.notes.read": "all" });
    for (const [at, today, until] of [
      ["2026-12-27T16:59:59.999Z", "2026-12-27", "2027-01-06"],
      ["2026-12-27T17:00:00Z", "2026-12-28", "2027-01-07"],
    ] as const) {
      const { load, summarize } = setup(at);
      await summarize(reader);
      expect(load.mock.calls[0]?.[0]).toMatchObject({ today, until, followUpsOf: "saya" });
    }
  });

  it("minggu berjalan dimulai Senin 00.00 WIB", async () => {
    const { load, summarize } = setup(NOON);
    await summarize(actor({ "clients.read": "all" }));
    expect(load.mock.calls[0]?.[0].newSince).toBe(Date.parse("2026-12-27T17:00:00Z"));
  });

  it("tanpa izin catatan dengan cakupan penuh, follow up tidak diminta", async () => {
    for (const grants of [
      { "clients.read": "all" },
      { "clients.read": "all", "clients.notes.read": "own" },
    ] as const) {
      const { load, summarize } = setup(NOON);
      await summarize(actor(grants));
      expect(load.mock.calls[0]?.[0].followUpsOf).toBeNull();
    }
  });

  it("tanpa cakupan penuh atas klien, tidak ada yang dibaca", async () => {
    for (const grants of [
      {},
      { "clients.read": "assigned", "clients.notes.read": "all" },
      { "clients.notes.read": "all" },
    ] as const) {
      const { load, summarize } = setup(NOON);
      expect(await summarize(actor(grants))).toBeUndefined();
      expect(load).not.toHaveBeenCalled();
    }
  });

  it("tahap akhir ditandai tidak ada di papan", async () => {
    const { summarize } = setup(NOON);
    const result = await summarize(actor({ "clients.read": "all" }));
    expect(result?.clients.stages.map(({ key, isOnBoard }) => [key, isOnBoard])).toEqual([
      ["lead_in", true],
      ["lost", false],
    ]);
  });
});
