import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { defaultHeroText } from "@/lib/landing-hero";
import { denied, openApp, type Replies, signedIn } from "../../../test/render-app";

const API = "/api/v1/admin/landing";
const SAVED = {
  hero: { ...defaultHeroText, title: "Judul tersimpan" },
  version: 4,
  lastChange: { at: "2027-01-03T02:00:00.000Z", by: "Admin Contoh" },
};
const open = (data: unknown, replies: Replies = {}) =>
  openApp("/app/halaman-depan", {
    ...signedIn("master-data.manage"),
    [`GET ${API}`]: () => Response.json({ data }),
    ...replies,
  });
const sent = () => {
  const call = vi.mocked(fetch).mock.calls.findLast(([, init]) => init?.method === "PUT");
  return JSON.parse(String(call?.[1]?.body));
};
const title = () => screen.findByLabelText<HTMLInputElement>("Judul");
const save = () => screen.getByRole("button", { name: "Simpan" });

describe("Halaman Depan", () => {
  it("menutup halaman bagi yang tidak berhak", async () => {
    openApp("/app/halaman-depan", signedIn("clients.read"));
    expect(await screen.findByText("Tidak punya akses")).toBeTruthy();
  });

  it("belum diatur: memuat teks bawaan, dan baru bisa disimpan sesudah diubah", async () => {
    open({ hero: null, version: 1, lastChange: null });
    expect((await title()).value).toBe(defaultHeroText.title);
    expect(screen.getByText(/Belum pernah diubah/)).toBeTruthy();
    expect(save()).toHaveProperty("disabled", true);
  });

  it("menyimpan dengan versinya, dan menolak isian kosong sebelum dikirim", async () => {
    const user = userEvent.setup();
    const put = vi.fn(() => Response.json({ data: { ...SAVED, version: 5 } }));
    open(SAVED, { [`PUT ${API}`]: put });
    await user.clear(await title());
    await user.click(save());
    expect(await screen.findByText("Judul wajib diisi.")).toBeTruthy();
    expect(put).not.toHaveBeenCalled();
    await user.type(await title(), "Judul baru");
    await user.click(save());
    expect(await screen.findByText("Teks halaman depan disimpan.")).toBeTruthy();
    expect(sent()).toEqual({ hero: { ...SAVED.hero, title: "Judul baru" }, version: 4 });
  });

  it("menyebut pengubah terakhir, dan bisa diisi lagi dengan teks bawaan", async () => {
    const user = userEvent.setup();
    open(SAVED);
    expect((await title()).value).toBe("Judul tersimpan");
    expect(screen.getByText(/Terakhir diubah Admin Contoh, 3 Jan 2027.*09.00 WIB/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Isi dengan teks bawaan" }));
    expect((await title()).value).toBe(defaultHeroText.title);
    expect(save()).toHaveProperty("disabled", false);
  });

  it("bentrokan versi: pesannya tampil dan isiannya tidak hilang", async () => {
    const user = userEvent.setup();
    open(SAVED, { [`PUT ${API}`]: () => denied(409, "STALE_VERSION", "Sudah diubah orang lain.") });
    await user.clear(await title());
    await user.type(await title(), "Judul saya");
    await user.click(save());
    expect(await screen.findByText("Sudah diubah orang lain.")).toBeTruthy();
    expect((await title()).value).toBe("Judul saya");
  });
});
