import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { openApp, type Replies } from "../../test/render-app";

const MEMBER = "/portal/masuk";
const INTERNAL = "/app/masuk";
const open = (path: string, replies: Replies = {}) =>
  openApp(path, {
    "GET /auth/options": () => Response.json({ data: { google: true, localUsers: [] } }),
    "GET /api/v1/public/registration": () => Response.json({ data: { isOpen: false } }),
    ...replies,
  });
const pages = {
  [MEMBER]: {
    title: "Selamat Datang",
    tab: "Member / Klien",
    google: "/auth/google/start?door=member",
    services: ["Konsultasi Awal", "Initial Business Check", "Pre-Assessment"],
  },
  [INTERNAL]: {
    title: "Portal Tim & Konsultan",
    tab: "Tim & Konsultan",
    google: "/auth/google/start",
    services: ["Manajemen Klien", "Manajemen Proyek", "Manajemen Konsultan"],
  },
};
async function expectPage(path: keyof typeof pages) {
  const { title, tab, google, services } = pages[path];
  expect(await screen.findByRole("heading", { level: 1, name: title })).toBeTruthy();
  const tabs = within(screen.getByRole("navigation", { name: "Jenis akun" }));
  expect(
    tabs.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")]),
  ).toEqual([
    ["Member / Klien", MEMBER],
    ["Tim & Konsultan", INTERNAL],
  ]);
  expect(tabs.getByRole("link", { current: "page" }).textContent).toBe(tab);
  const start = await screen.findByRole("link", { name: "Masuk dengan Google" });
  expect(start.getAttribute("href")).toBe(google);
  expect(
    within(screen.getByRole("complementary"))
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent),
  ).toEqual(services);
}

describe("dua halaman masuk", () => {
  it.each([MEMBER, INTERNAL] as const)(
    "%s dibuka langsung: isi dan tabnya sesuai",
    async (path) => {
      open(path);
      await expectPage(path);
      expect(Boolean(screen.queryByText("Akses Khusus"))).toBe(path === INTERNAL);
      // Belum disahkan atau belum ada, jadi tidak boleh ditampilkan.
      expect(document.body.textContent).not.toMatch(
        /kebijakan privasi|ketentuan penggunaan|24\/7|SLA|compliance|standar global|hubungi admin/i,
      );
    },
  );

  it("berpindah lewat tab, Back, dan Forward mengikuti alamat", async () => {
    const router = open(MEMBER);
    await expectPage(MEMBER);
    await userEvent.click(screen.getByRole("link", { name: "Tim & Konsultan" }));
    await expectPage(INTERNAL);
    expect(router.state.location.pathname).toBe(INTERNAL);
    expect(document.activeElement?.textContent).toBe("Tim & Konsultan");
    await act(async () => void (await router.navigate(-1)));
    await expectPage(MEMBER);
    await act(async () => void (await router.navigate(1)));
    await expectPage(INTERNAL);
  });

  it("alasan ditolak tidak terbawa ke tab lain", async () => {
    const router = open(`${INTERNAL}?gagal=salah-pintu`);
    expect((await screen.findByRole("alert")).textContent).toMatch(/tab Member \/ Klien/);
    await userEvent.click(screen.getByRole("link", { name: "Member / Klien" }));
    await expectPage(MEMBER);
    expect(router.state.location.search).toBe("");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("akun internal di pintu Member diarahkan ke tab yang benar", async () => {
    open(`${MEMBER}?gagal=salah-pintu`);
    expect((await screen.findByRole("alert")).textContent).toMatch(/tab Tim & Konsultan/);
  });

  it("pendaftaran tertutup: tidak ada formulir, dan statusnya hanya ditanya bila diperlukan", async () => {
    open(MEMBER);
    await expectPage(MEMBER);
    const asked = () =>
      vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes("/public/registration"));
    expect(asked()).toHaveLength(0);
    expect(document.querySelector("form, input")).toBeNull();
  });

  it("di tengah pendaftaran, tab disembunyikan dan judulnya berganti", async () => {
    open(`${MEMBER}?lanjut=daftar`, {
      "GET /api/v1/public/registration": () =>
        Response.json(
          {
            data: {
              isOpen: true,
              form: {
                email: "uji@contoh.test",
                googleName: "Uji",
                consent: { version: "v1", body: "Teks sintetis." },
                turnstileSiteKey: "0xfixture",
              },
            },
          },
          { headers: { "X-Registration-Context": "c" } },
        ),
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Persetujuan pendaftaran" }),
    ).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Jenis akun" })).toBeNull();
  });
});
