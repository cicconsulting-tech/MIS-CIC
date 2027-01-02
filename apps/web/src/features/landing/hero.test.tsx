import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultHeroText } from "@/lib/landing-hero";
import { HERO_WAIT_MS, loadHeroText } from "./hero";
import { LandingPage } from "./LandingPage";

const HERO = { ...defaultHeroText, title: "Judul dari admin", primaryLabel: "Mulai di sini" };
const DEFAULT = `${defaultHeroText.title} ${defaultHeroText.highlight}`;
const heading = () => screen.getByRole("heading", { level: 1, hidden: true });
const isHidden = () => heading().closest(".invisible") !== null;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("teks bagian utama", () => {
  it("menahan teks bawaan sampai teks yang diatur datang", async () => {
    render(<LandingPage loadHero={async () => HERO} />);
    expect(isHidden()).toBe(true);
    await wait(0);
    expect(isHidden()).toBe(false);
    expect(heading().textContent).toBe(`Judul dari admin ${HERO.highlight}`);
    expect(screen.getByRole("link", { name: "Mulai di sini" }).getAttribute("href")).toBe(
      "#layanan",
    );
  });

  it.each([
    ["belum diatur", async () => null],
    ["gagal dimuat", async () => Promise.reject(new Error("gagal"))],
  ])("memakai teks bawaan bila %s", async (_name, load) => {
    render(<LandingPage loadHero={load} />);
    await wait(0);
    expect(isHidden()).toBe(false);
    expect(heading().textContent).toBe(DEFAULT);
  });

  it("server lambat: teks bawaan tampil sesudah batas tunggu, lalu diganti", async () => {
    render(
      <LandingPage
        loadHero={() => new Promise((resolve) => setTimeout(() => resolve(HERO), 5_000))}
      />,
    );
    await wait(HERO_WAIT_MS);
    expect(isHidden()).toBe(false);
    expect(heading().textContent).toBe(DEFAULT);
    await wait(5_000);
    expect(heading().textContent).toMatch(/^Judul dari admin/);
  });

  it("menolak jawaban gagal dan bentuk yang tidak dikenal", async () => {
    const { signal } = new AbortController();
    const reply = (response: Response) => vi.mocked(fetch).mockResolvedValueOnce(response);
    reply(Response.json({ data: { hero: HERO } }));
    expect(await loadHeroText(signal)).toEqual(HERO);
    reply(Response.json({ data: { hero: HERO } }, { status: 429 }));
    await expect(loadHeroText(signal)).rejects.toThrow();
    reply(Response.json({ data: { hero: { title: "Saja" } } }));
    await expect(loadHeroText(signal)).rejects.toThrow();
  });
});
