import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { denied, openApp } from "../../../test/render-app";

afterEach(() => vi.unstubAllEnvs());

describe("pendaftaran Member", () => {
  it("menampilkan status tertutup tanpa formulir atau widget", async () => {
    openApp("/portal/daftar", {
      "GET /api/v1/public/registration": () => Response.json({ data: { isOpen: false } }),
    });
    expect(await screen.findByText("Pendaftaran Member sedang ditutup.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Daftar Member" })).toBeNull();
    expect(document.querySelector('script[src*="turnstile"]')).toBeNull();
  });

  it("mengarahkan pengunjung tanpa bukti ke pintu Google Member", async () => {
    openApp("/portal/daftar", {
      "GET /api/v1/public/registration": () => Response.json({ data: { isOpen: true } }),
    });
    const start = await screen.findByRole("link", { name: "Lanjut dengan Google" });
    expect(start.getAttribute("href")).toBe("/auth/google/start?door=member");
    expect(screen.queryByRole("button", { name: "Daftar Member" })).toBeNull();
  });

  it("mengirim formulir tanpa identitas Google dari browser, setelah menyetujui consent", async () => {
    vi.stubEnv("VITE_MEMBER_TURNSTILE_SITE_KEY", "fixture-widget");
    vi.stubGlobal("turnstile", {
      render: (_element: HTMLElement, options: { callback: (token: string) => void }) => {
        options.callback("fixture-token");
        return "fixture-id";
      },
      remove: vi.fn(),
    });
    const user = userEvent.setup();
    openApp("/portal/daftar", {
      "GET /api/v1/public/registration": () =>
        Response.json(
          {
            data: {
              isOpen: true,
              form: {
                email: "fixture@example.test",
                consent: { version: "v1", body: "Persetujuan sintetis." },
                sectors: [{ id: "sector", label: "Sektor Contoh" }],
                provinces: [{ code: "32", name: "Provinsi Contoh" }],
                cities: [{ code: "3201", provinceCode: "32", name: "Kota Contoh" }],
              },
            },
          },
          { headers: { "X-Registration-Context": "fixture-form-context" } },
        ),
      "POST /api/v1/public/members": () => denied(403, "FORBIDDEN", "Pemeriksaan keamanan gagal."),
    });
    expect((await screen.findByLabelText("Email Google")).hasAttribute("readonly")).toBe(true);
    const consent = screen.getByRole("checkbox");
    expect((consent as HTMLInputElement).checked).toBe(false);
    await user.type(screen.getByLabelText("Nama lengkap"), "Gita Contoh");
    await user.type(screen.getByLabelText("Nomor WhatsApp"), "+6281200000001");
    await user.selectOptions(screen.getByLabelText("Provinsi"), "32");
    await screen.findByRole("option", { name: "Kota Contoh" });
    await user.selectOptions(screen.getByLabelText("Kota atau kabupaten"), "3201");
    await user.type(screen.getByLabelText("Kecamatan"), "Kecamatan Contoh");
    await user.type(screen.getByLabelText("Nama usaha"), "Usaha Contoh");
    await user.selectOptions(screen.getByLabelText("Jenis bisnis"), "sector");
    await user.click(consent);
    await user.click(screen.getByRole("button", { name: "Daftar Member" }));
    await screen.findByText("Pemeriksaan keamanan gagal.");
    const posted = vi.mocked(fetch).mock.calls.find(([url]) => url === "/api/v1/public/members");
    expect(JSON.parse(String(posted?.[1]?.body))).toEqual({
      name: "Gita Contoh",
      phoneE164: "+6281200000001",
      cityCode: "3201",
      districtName: "Kecamatan Contoh",
      businessName: "Usaha Contoh",
      businessSectorOptionId: "sector",
      businessAddress: null,
      consent: true,
      consentVersion: "v1",
      turnstileToken: "fixture-token",
    });
    expect(new Headers(posted?.[1]?.headers).has("X-Expected-Actor")).toBe(false);
    expect(new Headers(posted?.[1]?.headers).get("X-Registration-Context")).toBe(
      "fixture-form-context",
    );
  });
});
