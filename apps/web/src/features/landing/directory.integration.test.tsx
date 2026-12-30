import type { PublicConsultantsResponse } from "@cic/contracts";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import svg from "./assets/indonesia-provinces.svg?raw";
import { consultantMap } from "./consultant-map";
import { loadPublicDirectory } from "./directory-api";
import { LandingPage } from "./LandingPage";

const body: PublicConsultantsResponse = {
  data: {
    profiles: [
      {
        publicId: "00000000000000000000000000000001",
        displayName: "Profil Contoh Barat",
        province: { code: "32", name: "Jabar" },
        city: "Bandung",
        expertise: ["SDM"],
      },
      {
        publicId: "00000000000000000000000000000002",
        displayName: "Profil Contoh Timur",
        province: { code: "35", name: "Jawa Timur" },
        expertise: ["Strategi Bisnis"],
      },
    ],
  },
};

function mockDirectory(respond: () => Response | Promise<Response>) {
  const transport = vi.fn<typeof fetch>(async (input) => {
    if (String(input) === "/api/v1/public/landing/consultants") return respond();
    if (String(input).includes("indonesia-provinces")) return new Response(svg);
    throw new Error("Unexpected request");
  });
  vi.stubGlobal("fetch", transport);
  return transport;
}

const source = { load: loadPublicDirectory, map: consultantMap };
const renderDirectory = () => render(<LandingPage directorySource={source} />);

describe("integrasi direktori landing", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("menjaga landing saat memuat dan memakai respons yang sama untuk peta, ranking, filter, dan kartu", async () => {
    const pending = Promise.withResolvers<Response>();
    const transport = mockDirectory(() => pending.promise);
    const user = userEvent.setup();
    renderDirectory();

    await screen.findByText("Memuat direktori konsultan…");
    expect(screen.getAllByRole("link", { name: "Kontak" }).length).toBeGreaterThan(0);
    // Teksnya digambar lebih dulu; permintaannya baru dikirim oleh efek sesudahnya.
    await vi.waitFor(() =>
      expect(transport).toHaveBeenCalledWith("/api/v1/public/landing/consultants", {
        method: "GET",
        credentials: "omit",
        headers: { Accept: "application/json" },
        signal: expect.any(AbortSignal),
      }),
    );

    await act(async () => pending.resolve(Response.json(body)));
    const directory = screen.getByRole("region", {
      name: "Jaringan Konsultan di Seluruh Indonesia",
    });
    const map = await within(directory).findByRole("group", { name: /Peta interaktif/ });
    const west = within(map).getByRole("button", { name: "Jawa Barat: 1 konsultan" });
    expect(
      within(directory).getByRole("button", { name: "Jabar: 1 konsultan dalam ranking" }),
    ).toBeTruthy();

    await user.click(west);
    expect(within(directory).getByText("Profil Contoh Barat")).toBeTruthy();
    expect(within(directory).queryByText("Profil Contoh Timur")).toBeNull();
    await user.click(within(directory).getByRole("button", { name: "Reset filter" }));
    await user.click(within(directory).getByRole("button", { name: "Strategi Bisnis" }));
    expect(
      within(directory).queryByRole("button", { name: "Jabar: 1 konsultan dalam ranking" }),
    ).toBeNull();
    expect(within(map).getByRole("button", { name: "Jawa Timur: 1 konsultan" })).toBeTruthy();
    expect(within(directory).queryByText("Profil Contoh Barat")).toBeNull();
    expect(within(directory).getByText("Profil Contoh Timur")).toBeTruthy();
    expect(transport.mock.calls.filter(([path]) => String(path).startsWith("/api/"))).toHaveLength(
      1,
    );
  });

  it("membedakan respons kosong dari kegagalan", async () => {
    mockDirectory(() => Response.json({ data: { profiles: [] } }));
    renderDirectory();
    expect(await screen.findByText(/^Belum ada profil konsultan yang tersedia\./)).toBeTruthy();
    // Petanya tetap ada, tanpa angka, tombol provinsi, saringan, atau ranking.
    expect(await screen.findByRole("img", { name: "Peta provinsi Indonesia" })).toBeTruthy();
    const directory = within(
      screen.getByRole("region", { name: "Jaringan Konsultan di Seluruh Indonesia" }),
    );
    expect(directory.queryByRole("button")).toBeNull();
    expect(directory.queryByRole("combobox")).toBeNull();
    expect(directory.queryByRole("list")).toBeNull();
    expect(directory.queryByText(/\d+ konsultan|Sedikit/)).toBeNull();
    expect(screen.queryByText("Daerah Terbanyak")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    () => new Response("private upstream error", { status: 503 }),
    // Jawaban WAF: halaman HTML 403.
    () =>
      new Response("<!DOCTYPE html>private", {
        status: 403,
        headers: { "content-type": "text/html" },
      }),
    () =>
      Response.json({
        data: { profiles: [{ ...body.data.profiles[0], email: "private@example.test" }] },
      }),
  ])(
    "menampilkan galat lokal dan mencoba ulang tanpa menyebarkan payload upstream",
    async (failure) => {
      const user = userEvent.setup();
      const respond = vi.fn(() => Response.json(body)).mockImplementationOnce(failure);
      mockDirectory(respond);
      renderDirectory();

      expect((await screen.findByRole("alert")).textContent).toBe(
        "Direktori konsultan belum bisa dimuat.",
      );
      expect(screen.queryByText(/private/)).toBeNull();
      expect(await screen.findByRole("img", { name: "Peta provinsi Indonesia" })).toBeTruthy();
      expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
      expect(screen.getByRole("contentinfo")).toBeTruthy();
      await user.click(screen.getByRole("button", { name: "Coba lagi" }));
      expect(await screen.findByText("Profil Contoh Barat")).toBeTruthy();
      expect(respond).toHaveBeenCalledTimes(2);
    },
  );

  it("membatalkan permintaan saat halaman dilepas", async () => {
    const pending = Promise.withResolvers<Response>();
    const transport = mockDirectory(() => pending.promise);
    const page = renderDirectory();
    await screen.findByText("Memuat direktori konsultan…");
    await vi.waitFor(() => expect(transport).toHaveBeenCalled());
    const signal = transport.mock.calls[0]?.[1]?.signal;
    page.unmount();
    expect(signal?.aborted).toBe(true);
    await act(async () => pending.resolve(Response.json(body)));
  });
});
