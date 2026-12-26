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
  mine: { today: 1, overdue: 12, next: item("k2", "Toko Dua", "2026-12-20") },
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
const expertise = {
  consultants: 20,
  assignments: 40,
  top: [
    { id: "e1", label: "Pemasaran", isActive: true, total: 15 },
    { id: "e2", label: "SDM", isActive: false, total: 5 },
  ],
  others: { categories: 53, assignments: 20 },
};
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
        [user.scopes["clients.read"], user.scopes["consultants.read"]].includes("all")
          ? reply()
          : denied(403, "FORBIDDEN", "Ditolak."),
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

  it("follow up saya: dua angka dan satu pintasan, bukan daftar", async () => {
    open();
    const mine = within(await panel("Follow up saya"));
    const next = await mine.findByRole("link", { name: /lewat tenggat.*Toko Dua.*20 Des 2026/i });
    expect(next.getAttribute("href")).toBe("/app/klien/k2");
    expect(mine.getAllByRole("link")).toHaveLength(1);
    expect(mine.queryByRole("list")).toBeNull();
    expect(mine.getAllByRole("definition").map(({ textContent }) => textContent)).toEqual([
      "1",
      "12",
    ]);
  });

  it("follow up saya tanpa yang lewat tenggat mengarah ke yang hari ini", async () => {
    const mine = { today: 2, overdue: 0, next: item("k1", "Kopi Satu", "2026-12-27") };
    open(CENTRAL, () =>
      ok({ ...FULL, clients: { ...clients, followUps: { ...followUps, mine } } }),
    );
    const found = within(await panel("Follow up saya"));
    expect(await found.findByRole("link", { name: /Berikutnya hari ini.*Kopi Satu/ })).toBeTruthy();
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

  it("expertise: unit hitung, jumlah orang, persentase, nonaktif, dan Lainnya", async () => {
    open();
    const found = within(await panel("Expertise konsultan"));
    const first = await found.findByRole("link", { name: "Pemasaran · 15 (37,5%)" });
    expect(first.getAttribute("href")).toBe("/app/konsultan?expertise=e1");
    expect(found.getAllByRole("listitem").map(({ textContent }) => textContent)).toEqual([
      "Pemasaran · 15 (37,5%)",
      "SDM (nonaktif) · 5 (12,5%)",
      "Lainnya (53 expertise) · 20 (50%)",
    ]);
    expect(found.queryByRole("link", { name: /Lainnya/ })).toBeNull();
    expect(
      found.getByText((_, element) =>
        /^40 penetapan expertise dari 20 konsultan bersedia$/.test(
          element?.tagName === "P" ? (element.textContent ?? "") : "",
        ),
      ),
    ).toBeTruthy();
    expect(found.getByText(/dihitung sekali per konsultan/)).toBeTruthy();
  });

  it("bersedia tanpa expertise tidak disebut tidak ada yang bersedia", async () => {
    const none = { categories: 0, assignments: 0 };
    const empty = { consultants: 0, assignments: 0, top: [], others: none };
    open(CENTRAL, () => ok({ ...FULL, consultants: { total: 4, available: 3, expertise: empty } }));
    expect(await screen.findByText(/3 konsultan bersedia, tetapi belum ada/)).toBeTruthy();
    expect(screen.queryByText("Belum ada konsultan yang bersedia.")).toBeNull();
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
        consultants: {
          total: 0,
          available: 0,
          expertise: {
            consultants: 0,
            assignments: 0,
            top: [],
            others: { categories: 0, assignments: 0 },
          },
        },
        clients: {
          newThisWeek: 0,
          agreement: { reached: 0, total: 0 },
          stages: stages(0, 0, 0),
          followUps: { never: 0, overdue: 0, mine: { today: 0, overdue: 0, next: null } },
        },
      }),
    );
    expect(await screen.findByText(/Belum ada klien/)).toBeTruthy();
    expect(screen.getByText(/Tidak ada follow up Anda/)).toBeTruthy();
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

  it("tanpa izin klien, bagian konsultan berdiri sendiri, juga saat memuat", async () => {
    let answer: (response: Response) => void = () => {};
    open(
      ["consultants.read"],
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    await screen.findByText("Memuat expertise konsultan…");
    const nothingAboutClients = () =>
      expect(main().queryByText(/klien|follow up|agenda|konversi/i)).toBeNull();
    nothingAboutClients();
    await act(async () => answer(ok({ today: FULL.today, consultants: FULL.consultants })));
    expect(
      await screen.findByRole("link", { name: /^Konsultan bersedia, dari 52\s*40$/ }),
    ).toBeTruthy();
    nothingAboutClients();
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
