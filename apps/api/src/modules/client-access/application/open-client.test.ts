import { describe, expect, it, vi } from "vitest";
import { createOpenDelegatedClient } from "./open-client";
import type { ClientAccess, ClientAccessStore } from "./ports";

const actor = { userId: "k1", name: "Contoh", permissions: new Map() };
const old: ClientAccess = { delegationId: "lama", groups: ["business"] };
const fresh: ClientAccess = { delegationId: "baru", groups: ["operations"] };
const client = { groups: { operations: { dailyManager: null } } };
const run = (find: ClientAccessStore["find"], open: ClientAccessStore["open"]) =>
  createOpenDelegatedClient({
    access: { find, open },
    now: () => 1000,
    dateOf: () => "2026-12-27",
  })(actor, "p1");

describe("membuka data klien lewat delegasi", () => {
  it("tanpa delegasi tidak pernah membaca data", async () => {
    const open = vi.fn();
    await expect(run(async () => null, open)).rejects.toThrow(/Belum ada data klien/);
    expect(open).not.toHaveBeenCalled();
  });

  it("delegasi yang diganti di tengah jalan dibaca lagi dengan yang baru", async () => {
    const find = vi.fn().mockResolvedValueOnce(old).mockResolvedValueOnce(fresh);
    const open = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(client);
    expect(await run(find, open)).toEqual(client);
    expect(open.mock.calls.map(([access]) => access.delegationId)).toEqual(["lama", "baru"]);
  });

  it("yang dicabut di tengah jalan ditolak, dan tidak dicoba tanpa henti", async () => {
    await expect(
      run(vi.fn().mockResolvedValueOnce(old).mockResolvedValue(null), async () => null),
    ).rejects.toThrow(/Belum ada/);
    const find = vi.fn().mockResolvedValue(old);
    await expect(run(find, async () => null)).rejects.toThrow(/Belum ada/);
    expect(find).toHaveBeenCalledTimes(2);
  });
});
