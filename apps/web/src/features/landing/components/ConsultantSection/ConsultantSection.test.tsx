import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import svg from "../../assets/indonesia-provinces.svg?raw";
import { ConsultantSection } from "./ConsultantSection";

afterEach(() => vi.unstubAllGlobals());

it("menyinkronkan keyboard pada peta, filter, ranking, grid, dan reset", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(svg)),
  );
  render(
    <ConsultantSection
      directory={{
        map: { url: "/peta.svg", credit: "Peta uji", creditHref: "https://example.test/" },
        provinceCounts: {},
        topRegions: [],
        expertise: ["SDM", "Pemasaran"],
        people: [
          { name: "Contoh A", place: "Surabaya, Jawa Timur", expertise: ["SDM"] },
          { name: "Contoh B", place: "Bandar Lampung, Lampung", expertise: ["Pemasaran"] },
        ],
        note: "Data uji",
      }}
    />,
  );

  const filter = screen.getByRole<HTMLSelectElement>("combobox", { name: "Provinsi" });
  const map = await screen.findByRole("group", { name: /Peta interaktif/ });
  const eastJava = within(map).getByRole("button", { name: "Jawa Timur: 1 konsultan" });
  eastJava.focus();
  fireEvent.keyDown(eastJava, { key: " " });
  expect(filter.value).toBe("Jawa Timur");
  expect(eastJava.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("Contoh A")).toBeTruthy();
  expect(screen.queryByText("Contoh B")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Pemasaran" }));
  expect(screen.getByRole("status").textContent).toBe("Tidak ada profil yang cocok.");
  expect(
    screen.queryByRole("button", { name: "Jawa Timur: 1 konsultan dalam ranking" }),
  ).toBeNull();
  expect(eastJava.getAttribute("aria-label")).toBe("Jawa Timur: 0 konsultan");

  fireEvent.click(screen.getByRole("button", { name: "Lampung: 1 konsultan dalam ranking" }));
  expect(filter.value).toBe("Lampung");
  expect(screen.getByText("Contoh B")).toBeTruthy();
  expect(
    within(map).getByRole("button", { name: "Lampung: 1 konsultan" }).getAttribute("aria-pressed"),
  ).toBe("true");

  fireEvent.change(filter, { target: { value: "Jawa Timur" } });
  expect(eastJava.getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Reset filter" }));
  expect(filter.value).toBe("");
  expect(screen.getByRole("button", { name: "Semua" }).getAttribute("aria-pressed")).toBe("true");
  expect(
    within(screen.getByRole("list", { name: "Profil konsultan" })).getAllByRole("listitem"),
  ).toHaveLength(2);
});
