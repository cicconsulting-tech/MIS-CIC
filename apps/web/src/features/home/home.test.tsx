import { focusManager } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { navigation } from "@/app/navigation";
import { createQueryClient } from "@/app/query-client";
import { denied, meData, openApp, type Replies } from "../../../test/render-app";
import { quickActions } from "./components/QuickActions/QuickActions";

const URL = "/api/v1/dashboard/summary";
const CENTRAL = ["clients.read", "clients.notes.read", "consultants.read"];
const item = (id: string, businessName: string, dueOn: string) => ({
  clientId: id,
  code: `CIC-C-${id}`,
  businessName,
  stage: "Lead masuk",
  dueOn,
});
const stages = (lead: number, agreement: number, lost: number) => [
  { key: "lead_in", label: "Lead masuk", total: lead, isOnBoard: true },
  { key: "agreement", label: "Akad", total: agreement, isOnBoard: true },
  { key: "lost", label: "Tidak lanjut", total: lost, isOnBoard: false },
];
const followUps = {
  never: 2,
  overdue: 7,
  mine: {
    today: { total: 1, items: [item("k1", "Kopi Satu", "2026-12-27")] },
    overdue: { total: 12, items: [item("k2", "Toko Dua", "2026-12-20")] },
  },
};
const clients = {
  newThisWeek: 3,
  agreement: { reached: 1, total: 8 },
  stages: stages(4, 2, 2),
  followUps,
};
const FULL = { today: "2026-12-27", clients, consultants: { total: 52, available: 40 } };
const ok = (data: unknown) => Response.json({ data });
const reads = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url) === URL);

function open(permissions = CENTRAL, reply: Replies[string] = () => ok(FULL)) {
  const client = createQueryClient();
  let user = meData("u1", "Alya", permissions);
  openApp(
    "/app",
    {
      "GET /api/v1/me": () => ok(user),
      // Seperti server: izinnya diperiksa di setiap permintaan.
      [`GET ${URL}`]: () =>
        user.scopes["clients.read"] === "all" ? reply() : denied(403, "FORBIDDEN", "Ditolak."),
    },
    client,
  );
  return {
    client,
    become: async (id: string, next: string[]) => {
      user = meData(id, "Alya", next);
      await act(() => client.invalidateQueries({ queryKey: ["me"] }));
    },
  };
}
const panel = (name: string) => screen.findByRole("region", { name });
const main = () => within(screen.getByRole("main"));

describe("Beranda Tim Pusat", () => {
  it("menampilkan angka, dan setiap angka membuka halaman yang merincinya", async () => {
    open();
    expect(await screen.findByRole("link", { name: /^Klien baru minggu ini\s*3$/ })).toBeTruthy();
    expect(screen.getByText(/^6 klien\s+berjalan$/)).toBeTruthy();
    expect(screen.getByText("12,5%")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /^Follow up terlambat \(semua PIC\)\s*7$/ }),
    ).toBeTruthy();
    const consultants = screen.getByRole("link", { name: /^Konsultan bersedia, dari 52\s*40$/ });
    expect(consultants.getAttribute("href")).toBe("/app/konsultan");
    expect(screen.getByText(/Ringkasan per 27 Des 2026/)).toBeTruthy();
  });

  it("follow up saya memisahkan hari ini dan terlambat, dan menyebut yang tidak tampil", async () => {
    open();
    const mine = within(await panel("Follow up saya"));
    expect((await mine.findByRole("link", { name: /Kopi Satu/ })).getAttribute("href")).toBe(
      "/app/klien/k1",
    );
    expect(mine.getByRole("link", { name: /Toko Dua.*20 Des 2026/ })).toBeTruthy();
    expect(mine.getByText(/Menampilkan 1 dari 12/)).toBeTruthy();
  });

  it("setiap tahap membuka Data Klien dengan saringannya; tahap akhir terpisah", async () => {
    open();
    const funnel = within(await panel("Klien per tahap"));
    expect((await funnel.findByRole("link", { name: /^Akad\s*2$/ })).getAttribute("href")).toBe(
      "/app/klien?stage=agreement",
    );
    expect(funnel.getByRole("link", { name: "Tidak lanjut: 2" })).toBeTruthy();
  });

  it("belum ada data: dijelaskan, dan konversi bukan 0%", async () => {
    const none = { total: 0, items: [] };
    open(CENTRAL, () =>
      ok({
        ...FULL,
        clients: {
          newThisWeek: 0,
          agreement: { reached: 0, total: 0 },
          stages: stages(0, 0, 0),
          followUps: { never: 0, overdue: 0, mine: { today: none, overdue: none } },
        },
      }),
    );
    expect(await screen.findByText(/Belum ada klien/)).toBeTruthy();
    expect(screen.getByText("Tidak ada yang jatuh tempo hari ini.")).toBeTruthy();
    expect(screen.getByText("Tidak ada yang terlambat.")).toBeTruthy();
    expect(screen.getByText("–")).toBeTruthy();
    expect(screen.queryByText(/%/)).toBeNull();
  });

  it("selama memuat tidak ada angka; gagal bisa dicoba lagi, dan aksi cepat tetap ada", async () => {
    let answer: (response: Response) => void = () => {};
    let reply = () =>
      new Promise<Response>((resolve) => {
        answer = resolve;
      });
    open(CENTRAL, () => reply());
    expect(await screen.findByText("Memuat klien per tahap…")).toBeTruthy();
    expect(main().queryByText("0")).toBeNull();
    await act(async () => answer(denied(500, "INTERNAL", "Gangguan.")));
    expect(await screen.findByText("Gangguan.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Buka papan CRM" })).toBeTruthy();
    reply = async () => ok(FULL);
    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(await screen.findByText("12,5%")).toBeTruthy();
  });

  it("satu permintaan, tanpa pemuatan berkala atau saat fokus kembali sebelum satu menit", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      open();
      await screen.findByText("12,5%");
      act(() => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
      });
      await act(() => vi.advanceTimersByTimeAsync(10 * 60_000));
      expect(reads()).toHaveLength(1);
    } finally {
      focusManager.setFocused(undefined);
      vi.useRealTimers();
    }
  });
});

describe("Beranda menurut izin", () => {
  it("tanpa izin catatan klien, tidak ada apa pun tentang follow up, juga saat memuat", async () => {
    const { followUps: _, ...rest } = clients;
    let answer: (response: Response) => void = () => {};
    open(
      ["clients.read", "consultants.read"],
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    await screen.findByText("Memuat klien per tahap…");
    expect(main().queryByText(/follow up/i)).toBeNull();
    await act(async () => answer(ok({ ...FULL, clients: rest })));
    expect(await screen.findByText("12,5%")).toBeTruthy();
    expect(main().queryByText(/follow up/i)).toBeNull();
  });

  it("konsultan hanya mendapat aksi cepatnya, dan ringkasannya tidak diminta", async () => {
    open(["consultants.read:own", "consultants.manage:own"]);
    const actions = within(await panel("Aksi cepat"));
    expect(actions.getAllByRole("link").map(({ textContent }) => textContent)).toEqual([
      "Perbarui profil saya",
      "Periksa status sistem",
    ]);
    expect(reads()).toHaveLength(0);
    expect(screen.queryByRole("region", { name: "Klien per tahap" })).toBeNull();
  });

  it("izin yang dicabut membuang angka lama dari layar dan cache", async () => {
    const { client, become } = open();
    await screen.findByText("12,5%");
    await become("u1", ["consultants.read:own"]);
    await waitFor(() => expect(screen.queryByText("12,5%")).toBeNull());
    const cached = client.getQueryCache().findAll({ queryKey: ["dashboard"] });
    expect(cached.filter(({ state }) => state.data !== undefined)).toEqual([]);
    expect(screen.queryByRole("region", { name: "Klien per tahap" })).toBeNull();
  });

  it("aksi cepat memakai izin yang sama dengan menunya", () => {
    for (const { to, permission, scope } of quickActions) {
      const menu = navigation.find((entry) => entry.to === to);
      expect(menu, to).toBeDefined();
      expect({ permission, scope }).toEqual({ permission: menu?.permission, scope: menu?.scope });
    }
  });
});
