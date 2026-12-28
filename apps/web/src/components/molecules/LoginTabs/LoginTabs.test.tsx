import { render, screen } from "@testing-library/react";
import { Users } from "lucide-react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { LoginTabs } from "./LoginTabs";

const tabs = [
  { to: "/satu", label: "Satu", icon: Users },
  { to: "/dua", label: "Dua", icon: Users },
];
const show = (focusActive = false) => {
  const element = <LoginTabs label="Pilihan" tabs={tabs} active="/dua" focusActive={focusActive} />;
  render(
    <RouterProvider
      router={createMemoryRouter([{ path: "*", element }], { initialEntries: ["/dua"] })}
    />,
  );
};

describe("LoginTabs", () => {
  it("setiap tab adalah link ke alamatnya, dan yang terbuka ditandai", () => {
    show();
    expect(screen.getByRole("navigation", { name: "Pilihan" })).toBeTruthy();
    const links = screen.getAllByRole("link");
    expect(
      links.map((link) => [
        link.textContent,
        link.getAttribute("href"),
        link.getAttribute("aria-current"),
      ]),
    ).toEqual([
      ["Satu", "/satu", null],
      ["Dua", "/dua", "page"],
    ]);
    for (const link of links) expect(link.className).toContain("min-h-11");
    expect(document.activeElement).toBe(document.body);
  });

  it("memindahkan fokus ke tab yang terbuka hanya bila diminta", () => {
    show(true);
    expect(document.activeElement?.textContent).toBe("Dua");
  });
});
