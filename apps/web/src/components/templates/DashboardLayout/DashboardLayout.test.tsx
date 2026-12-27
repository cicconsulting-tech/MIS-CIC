import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DashboardLayout } from "./DashboardLayout";

describe("DashboardLayout", () => {
  it("menempatkan setiap slot di landmark yang benar", () => {
    render(
      <DashboardLayout
        brand={<p>Merek lengkap</p>}
        compactBrand={<p>Merek singkat</p>}
        navigation={<nav aria-label="Menu utama">Menu</nav>}
        sidebarFooter={<button type="button">Keluar</button>}
        account={<button type="button">Akun</button>}
      >
        <h1>Isi</h1>
      </DashboardLayout>,
    );
    const main = screen.getByRole("main");
    expect(main.id).toBe("konten");
    expect(within(main).getByRole("heading", { name: "Isi" })).toBeTruthy();
    expect(main.className).toContain("max-w-page");
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("button", { name: "Akun" })).toBeTruthy();
    expect(within(header).getByText("Merek singkat")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Menu utama" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Langsung ke isi" }).getAttribute("href")).toBe(
      "#konten",
    );
  });

  it("hanya menu yang bergulir; merek dan bagian bawah selalu terlihat di desktop", () => {
    render(
      <DashboardLayout
        brand={<p>Merek</p>}
        compactBrand={null}
        navigation={<nav>Menu</nav>}
        sidebarFooter={<button type="button">Keluar</button>}
        account={null}
      >
        Isi
      </DashboardLayout>,
    );
    const scroller = screen.getByRole("navigation").parentElement;
    const footer = screen.getByRole("button", { name: "Keluar" }).parentElement;
    const sidebar = scroller?.parentElement;
    expect(footer?.parentElement).toBe(sidebar);
    expect(sidebar?.className).toContain("desktop:h-dvh");
    expect(sidebar?.className).not.toContain("overflow-y-auto");
    expect(scroller?.className).toContain("desktop:overflow-y-auto");
    expect(scroller?.className).toContain("desktop:min-h-0");
    for (const fixed of [footer, screen.getByText("Merek").parentElement]) {
      expect(fixed?.className).toContain("shrink-0");
      expect(fixed?.className).toContain("max-desktop:hidden");
    }
    expect(footer?.className).toContain("border-t");
  });
});
