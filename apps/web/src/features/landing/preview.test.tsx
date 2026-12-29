import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { landingPreview } from "./fixtures/preview";
import { LandingPage } from "./LandingPage";

/** Dampak dan Konsultan dimuat terpisah; tunggu sampai keduanya tampil. */
async function preview() {
  render(<LandingPage preview={landingPreview} />);
  await screen.findByRole("heading", { name: "Jaringan Konsultan di Seluruh Indonesia" });
}

describe("landing page mode pratinjau (data contoh)", () => {
  it("menandai halaman sebagai demo dan menampilkan semua bagian prototipe", async () => {
    await preview();
    expect(screen.getByText(/^Pratinjau demo\./)).toBeTruthy();
    const ids = [...document.querySelectorAll("main section[id]")].map((section) => section.id);
    expect(ids).toEqual(["profil", "layanan", "dampak", "konsultan", "kontak"]);
    const nav = screen.getByRole("navigation", { name: "Menu halaman depan" });
    expect(within(nav).getByRole("link", { name: "Gabung member" }).getAttribute("href")).toBe(
      "#kontak",
    );
    for (const name of ["Ajukan konsultasi", "Masuk member", "Masuk konsultan"])
      expect(screen.getByRole("link", { name })).toBeTruthy();
    expect(screen.queryByText(/belum dibuka/)).toBeNull();
    expect(screen.getByRole("link", { name: "Pelajari layanan kami" }).getAttribute("href")).toBe(
      "#layanan",
    );
    expect(
      within(screen.getByRole("list", { name: "Angka ringkas" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["6Usaha didampingi", "40Konsultan", "13Provinsi jangkauan"]);
  });

  it("menyebut angka dan profil sebagai contoh, dan tidak memuat formulir", async () => {
    await preview();
    expect(screen.getByText("Angka contoh untuk demo, bukan data CORe ISEC.")).toBeTruthy();
    expect(screen.getByText("Nama dan profil konsultan di atas adalah contoh.")).toBeTruthy();
    expect(document.querySelector("form, input, textarea")).toBeNull();
  });

  it("kontak dan media sosial di bagian Kontak dan footer berasal dari data yang sama", async () => {
    await preview();
    const section = within(document.getElementById("kontak") as HTMLElement);
    const footer = within(screen.getByRole("contentinfo"));
    const hrefs = (area: typeof section) =>
      area
        .getAllByRole("link")
        .map((link) => link.getAttribute("href") ?? "")
        .filter((href) => /^(https|mailto):/.test(href))
        .sort();
    expect(hrefs(section)).toEqual([
      "https://wa.me/6285284837710",
      "https://www.facebook.com/coreislamiceconomic",
      "https://www.instagram.com/coreisec.consulting",
      "https://www.youtube.com/@COReISECTV",
      "https://x.com/core_economic",
      "mailto:coreisec.consulting@gmail.com",
    ]);
    expect(hrefs(footer)).toEqual(hrefs(section));
    expect(section.queryByText(/Jam layanan|undangan Tim Pusat/)).toBeNull();
    expect(section.getByRole("link", { name: "Instagram: @coreisec.consulting" })).toBeTruthy();
    expect(section.getByRole("link", { name: "Facebook: coreislamiceconomic" })).toBeTruthy();
  });

  it("memfilter kartu konsultan menurut expertise, paling banyak delapan", async () => {
    await preview();
    const cards = () =>
      within(document.getElementById("konsultan") as HTMLElement)
        .getAllByRole("listitem")
        .map((item) => item.querySelector("b")?.textContent);
    expect(cards()).toHaveLength(8);
    expect(cards().every((name) => name?.startsWith("Konsultan Contoh "))).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Legal & Akad" }));
    expect(screen.getByRole("button", { name: "Legal & Akad" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    const expected = (landingPreview.consultants?.people ?? [])
      .filter((person) => person.expertise.includes("Legal & Akad"))
      .slice(0, 8)
      .map((person) => person.name);
    expect(cards()).toEqual(expected);
  });

  it("angka ringkas sama dengan isi direktori yang dihitung peta dan ranking", () => {
    const people = landingPreview.consultants?.people ?? [];
    const provinces = new Set(people.map(({ place }) => place.split(", ").at(-1)));
    expect(new Set(people.map(({ name }) => name)).size).toBe(people.length);
    expect(landingPreview.statistics.consultants).toBe(people.length);
    expect(landingPreview.statistics.provinces).toBe(provinces.size);
  });

  it("memakai peta berlisensi dan menampilkan atribusinya", async () => {
    await preview();
    expect(landingPreview.consultants?.map?.url).toMatch(/indonesia-provinces/);
    expect(screen.getByText(/© kontributor OpenStreetMap/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Lisensi" }).getAttribute("href")).toBe(
      "https://www.openstreetmap.org/copyright",
    );
    // Fetch di test selalu ditolak, jadi yang tampil keterangan, bukan peta.
    expect(await screen.findByText("Peta belum dapat ditampilkan.")).toBeTruthy();
  });
});
