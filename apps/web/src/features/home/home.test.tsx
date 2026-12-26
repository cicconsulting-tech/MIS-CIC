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
const activity = (id: string, businessName: string, dueOn: string) => ({
  kind: "follow_up",
  id,
  dueOn,
  clientId: id,
  businessName,
  pic: "Citra",
});
const agenda = {
  until: "2027-01-06",
  overdue: { total: 9, items: [activity("a1", "Batik Laras", "2026-12-20")] },
  today: { total: 1, items: [activity("a2", "Dapur Bunda", "2026-12-27")] },
  upcoming: {
    total: 2,
    items: [
      activity("a3", "Roti Hangat", "2026-12-28"),
      activity("a4", "Properti Contoh", "2027-01-02"),
    ],
  },
};
const expertise = [
  { id: "e1", label: "Pemasaran", total: 15 },
  { id: "e2", label: "SDM", total: 11 },
];
const FULL = {
  today: "2026-12-27",
  clients,
  agenda,
  consultants: { total: 52, available: 40, expertise },
};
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

  it("setiap tahap membuka Data Klien dengan saringannya, termasuk tahap akhir", async () => {
    open();
    const funnel = within(await panel("Perjalanan klien"));
    expect((await funnel.findByRole("link", { name: /^Akad\s*2$/ })).getAttribute("href")).toBe(
      "/app/klien?stage=agreement",
    );
    expect(funnel.getByRole("link", { name: /^Tidak lanjut\s*2$/ })).toBeTruthy();
  });

  it("agenda dikelompokkan: lewat tenggat, hari ini, lalu setiap hari mendatang", async () => {
    open();
    const found = within(await panel("Agenda terdekat"));
    await found.findByRole("link", { name: /Batik Laras/ });
    expect(
      found.getAllByRole("heading", { level: 3 }).map(({ textContent }) => textContent),
    ).toEqual([
      "Lewat tenggat (9)",
      "Hari ini · Minggu, 27 Des",
      "Besok · Senin, 28 Des",
      "Sabtu, 2 Jan",
    ]);
    const late = within(found.getByRole("region", { name: "Lewat tenggat (9)" }));
    expect(late.getByRole("link").getAttribute("href")).toBe("/app/klien/a1");
    expect(late.getByText("Lewat")).toBeTruthy();
    expect(late.getByText("Menampilkan 1 dari 9.")).toBeTruthy();
    expect(found.queryByText(/rapat|konsultasi|tenggat QA/i)).toBeNull();
  });

  it("expertise menyebut angkanya dan membuka konsultan dengan saringannya", async () => {
    open();
    const found = within(await panel("Expertise konsultan"));
    expect((await found.findByRole("link", { name: "Pemasaran · 15" })).getAttribute("href")).toBe(
      "/app/konsultan?expertise=e1",
    );
  });

  it("expertise yang lebih dari tujuh digabung, tanpa warna yang berulang", async () => {
    const many = Array.from({ length: 10 }, (_, index) => ({
      id: `e${index}`,
      label: `Bidang ${index}`,
      total: 10 - index,
    }));
    open(CENTRAL, () => ok({ ...FULL, consultants: { ...FULL.consultants, expertise: many } }));
    const found = within(await panel("Expertise konsultan"));
    expect(await found.findByText(/4 lainnya/)).toBeTruthy();
    expect(found.getAllByRole("listitem")).toHaveLength(7);
    expect(found.getByText("4 lainnya ·", { exact: false }).textContent).toBe("4 lainnya · 10");
  });

  // Tailwind hanya menyertakan variabel yang namanya tertulis utuh. Tanpa itu, donat tampil kosong
  // tanpa galat apa pun, dan jsdom tidak bisa melihatnya.
  it("nama variabel warna tidak pernah dirangkai", () => {
    const sources = import.meta.glob<string>("/src/**/*.tsx", {
      query: "?raw",
      import: "default",
      eager: true,
    });
    const files = Object.entries(sources).filter(([path]) => !path.endsWith(".test.tsx"));
    expect(files.length).toBeGreaterThan(50);
    expect(
      files.filter(([, code]) => /--color-[\w-]*\$\{/.test(code)).map(([path]) => path),
    ).toEqual([]);
  });

  it("belum ada data: dijelaskan, dan konversi bukan 0%", async () => {
    const none = { total: 0, items: [] };
    open(CENTRAL, () =>
      ok({
        ...FULL,
        agenda: { until: "2027-01-06", overdue: none, today: none, upcoming: none },
        consultants: { total: 0, available: 0, expertise: [] },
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
    expect(screen.getByText("Tidak ada agenda dari hari ini sampai Rabu, 6 Jan.")).toBeTruthy();
    expect(screen.getByText("Belum ada konsultan yang bersedia.")).toBeTruthy();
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
    expect(await screen.findByText("Memuat perjalanan klien…")).toBeTruthy();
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
    const { agenda: __, ...withoutAgenda } = FULL;
    let answer: (response: Response) => void = () => {};
    open(
      ["clients.read", "consultants.read"],
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    await screen.findByText("Memuat perjalanan klien…");
    expect(main().queryByText(/follow up|agenda/i)).toBeNull();
    await act(async () => answer(ok({ ...withoutAgenda, clients: rest })));
    expect(await screen.findByText("12,5%")).toBeTruthy();
    expect(main().queryByText(/follow up|agenda/i)).toBeNull();
  });

  it("konsultan hanya mendapat aksi cepatnya, dan ringkasannya tidak diminta", async () => {
    open(["consultants.read:own", "consultants.manage:own"]);
    const actions = within(await panel("Aksi cepat"));
    expect(actions.getAllByRole("link").map(({ textContent }) => textContent)).toEqual([
      "Perbarui profil saya",
      "Periksa status sistem",
    ]);
    expect(reads()).toHaveLength(0);
    expect(screen.queryByRole("region", { name: "Perjalanan klien" })).toBeNull();
  });

  it("izin yang dicabut membuang angka lama dari layar dan cache", async () => {
    const { client, become } = open();
    await screen.findByText("12,5%");
    await become("u1", ["consultants.read:own"]);
    await waitFor(() => expect(screen.queryByText("12,5%")).toBeNull());
    const cached = client.getQueryCache().findAll({ queryKey: ["dashboard"] });
    expect(cached.filter(({ state }) => state.data !== undefined)).toEqual([]);
    expect(screen.queryByRole("region", { name: "Perjalanan klien" })).toBeNull();
  });

  it("aksi cepat memakai izin yang sama dengan menunya", () => {
    for (const { to, permission, scope } of quickActions) {
      const menu = navigation.find((entry) => entry.to === to);
      expect(menu, to).toBeDefined();
      expect({ permission, scope }).toEqual({ permission: menu?.permission, scope: menu?.scope });
    }
  });
});
