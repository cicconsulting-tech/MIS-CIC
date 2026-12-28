import { render, screen, within } from "@testing-library/react";
import { Users } from "lucide-react";
import { describe, expect, it } from "vitest";
import { AuthLayout } from "./AuthLayout";

const panel = {
  title: "Judul panel",
  lead: "Keterangan panel",
  items: [{ icon: Users, title: "Layanan", detail: "Rincian layanan" }],
};

describe("AuthLayout", () => {
  it("menampilkan isi yang diberikan, dengan satu judul utama", () => {
    render(
      <AuthLayout
        title="Judul"
        lead="Keterangan"
        badge="Penanda"
        tabs={<p>Tab</p>}
        panel={{ ...panel, note: "Catatan" }}
        homeHref="/depan"
      >
        <p>Isi</p>
      </AuthLayout>,
    );
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([
      "Judul",
    ]);
    const main = within(screen.getByRole("main"));
    for (const text of ["Keterangan", "Penanda", "Tab", "Isi"])
      expect(main.getByText(text)).toBeTruthy();
    expect(main.getByRole("link", { name: "Kembali ke Beranda" }).getAttribute("href")).toBe(
      "/depan",
    );
    const aside = screen.getByRole("complementary", { name: "Judul panel" });
    for (const text of ["Layanan", "Rincian layanan", "Catatan"])
      expect(within(aside).getByText(text)).toBeTruthy();
    // Panelnya hanya tampil di desktop.
    expect(aside.className).toMatch(/\bhidden\b.*\bdesktop:flex\b/);
  });

  it("penanda, tab, dan catatan boleh kosong", () => {
    render(
      <AuthLayout title="Judul" lead="Keterangan" panel={panel} homeHref="/">
        <p>Isi</p>
      </AuthLayout>,
    );
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByText("Catatan")).toBeNull();
  });
});
