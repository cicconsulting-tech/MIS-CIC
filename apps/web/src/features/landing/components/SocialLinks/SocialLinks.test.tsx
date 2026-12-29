import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { publicContact } from "../../contact";
import { SocialLinks } from "./SocialLinks";

const accounts = publicContact.socials ?? [];

describe("tautan media sosial", () => {
  /*
   * LP04-D01: kolom pernah ditentukan lebar layar, sehingga area klik bertumpuk di 421–425 px. jsdom
   * tidak menghitung tata letak, jadi yang dijaga di sini aturan penyebabnya; ukurannya diperiksa di
   * Chrome (lihat SPRINT_LP_01).
   */
  it("menentukan jumlah kolom dari ruang di kartu, bukan dari lebar layar", () => {
    render(<SocialLinks accounts={accounts} look="list" />);
    const list = screen.getByRole("list", { name: "Media sosial" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(accounts.length);
    expect(list.classList).toContain("flex-wrap");
    for (const item of items) expect(item.classList).toContain("min-w-fit");
    const columns = [list, ...items].flatMap((element) => [...element.classList]);
    expect(columns.filter((name) => /:|grid-cols/.test(name))).toEqual([]);
  });

  it("menampilkan nama akun di kartu dan hanya ikon di footer, dengan nama yang tetap dibacakan", () => {
    const { rerender } = render(<SocialLinks accounts={accounts} look="list" />);
    const names = () =>
      screen
        .getAllByRole("link")
        .map((link) => [link.getAttribute("aria-label"), link.textContent]);
    expect(names()).toEqual([
      ["Instagram: @coreisec.consulting", "@coreisec.consulting"],
      ["YouTube: @COReISECTV", "@COReISECTV"],
    ]);
    rerender(<SocialLinks accounts={accounts} look="icons" />);
    expect(names()).toEqual([
      ["Instagram: @coreisec.consulting", ""],
      ["YouTube: @COReISECTV", ""],
    ]);
  });
});
