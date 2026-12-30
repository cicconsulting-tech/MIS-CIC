import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { denied, openApp } from "../../../test/render-app";

describe("pendaftaran Member", () => {
  it("menampilkan pesan memuat yang sesuai ketika kedua jawaban belum tiba", async () => {
    const pending = Promise.withResolvers<Response>();
    openApp("/portal/masuk?lanjut=daftar", {
      "GET /auth/options": () => pending.promise,
      "GET /api/v1/public/registration": () => pending.promise,
    });
    expect(await screen.findByText("Memuat pendaftaran\u2026")).toBeTruthy();
    expect(screen.getByText("Memuat pilihan masuk\u2026")).toBeTruthy();
  });

  it("menampilkan status tertutup tanpa formulir atau widget", async () => {
    openApp("/portal/masuk?lanjut=daftar", {
      "GET /auth/options": () => Response.json({ data: { google: true, localUsers: [] } }),
      "GET /api/v1/public/registration": () => Response.json({ data: { isOpen: false } }),
    });
    expect(await screen.findByText("Pendaftaran Member sedang ditutup.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Daftar Member" })).toBeNull();
    expect(document.querySelector('script[src*="turnstile"]')).toBeNull();
  });

  it("mengarahkan pengunjung tanpa bukti ke pintu Google Member", async () => {
    openApp("/portal/masuk?lanjut=daftar", {
      "GET /auth/options": () => Response.json({ data: { google: true, localUsers: [] } }),
      "GET /api/v1/public/registration": () => Response.json({ data: { isOpen: true } }),
    });
    const start = await screen.findByRole("link", { name: "Masuk dengan Google" });
    expect(start.getAttribute("href")).toBe("/auth/google/start?door=member");
    expect(screen.queryByRole("button", { name: "Daftar Member" })).toBeNull();
  });

  it("mengirim formulir tanpa identitas Google dari browser, setelah menyetujui consent", async () => {
    const sitekeys: string[] = [];
    vi.stubGlobal("turnstile", {
      render: (
        _element: HTMLElement,
        options: { sitekey: string; callback: (token: string) => void },
      ) => {
        sitekeys.push(options.sitekey);
        options.callback("fixture-token");
        return "fixture-id";
      },
      remove: vi.fn(),
    });
    const user = userEvent.setup();
    openApp("/portal/masuk?lanjut=daftar", {
      "GET /auth/options": () => Response.json({ data: { google: true, localUsers: [] } }),
      "GET /api/v1/public/registration": () =>
        Response.json(
          {
            data: {
              isOpen: true,
              form: {
                email: "fixture@example.test",
                googleName: null,
                consent: { version: "v1", body: "Persetujuan sintetis." },
                turnstileSiteKey: "0xkunci-dari-server",
              },
            },
          },
          { headers: { "X-Registration-Context": "fixture-form-context" } },
        ),
      "POST /api/v1/public/members": () => denied(403, "FORBIDDEN", "Pemeriksaan keamanan gagal."),
    });
    expect((await screen.findByLabelText("Email Google")).hasAttribute("readonly")).toBe(true);
    expect(new Set(sitekeys)).toEqual(new Set(["0xkunci-dari-server"]));
    const consent = screen.getByRole("checkbox");
    expect((consent as HTMLInputElement).checked).toBe(false);
    await user.type(screen.getByLabelText("Nama lengkap"), "Gita Contoh");
    await user.click(consent);
    await user.click(screen.getByRole("button", { name: "Daftar Member" }));
    await screen.findByText("Pemeriksaan keamanan gagal.");
    const posted = vi.mocked(fetch).mock.calls.find(([url]) => url === "/api/v1/public/members");
    expect(JSON.parse(String(posted?.[1]?.body))).toEqual({
      name: "Gita Contoh",
      consent: true,
      consentVersion: "v1",
      turnstileToken: "fixture-token",
    });
    expect(new Headers(posted?.[1]?.headers).has("X-Expected-Actor")).toBe(false);
    expect(new Headers(posted?.[1]?.headers).get("X-Registration-Context")).toBe(
      "fixture-form-context",
    );
  });

  it.each([
    ["110200", /pengaturan pemeriksaan keamanannya bermasalah/, false],
    ["300010", /Pemeriksaan keamanan gagal/, true],
  ])(
    "galat widget %s dijelaskan, dan formulir tetap tidak bisa dikirim",
    async (code, message, canRetry) => {
      vi.stubGlobal("turnstile", {
        render: (_: HTMLElement, options: { "error-callback": (code: string) => void }) => {
          options["error-callback"](code);
          return "fixture-id";
        },
        remove: vi.fn(),
      });
      openApp("/portal/masuk?lanjut=daftar", {
        "GET /auth/options": () => Response.json({ data: { google: true, localUsers: [] } }),
        "GET /api/v1/public/registration": () =>
          Response.json(
            {
              data: {
                isOpen: true,
                form: {
                  email: "fixture@example.test",
                  googleName: "Uji",
                  consent: { version: "v1", body: "Persetujuan sintetis." },
                  turnstileSiteKey: "0xkunci-dari-server",
                },
              },
            },
            { headers: { "X-Registration-Context": "c" } },
          ),
      });
      expect(await screen.findByText(message)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Coba lagi" }) !== null).toBe(canRetry);
      expect(screen.getByRole("button", { name: "Daftar Member" }).hasAttribute("disabled")).toBe(
        true,
      );
    },
  );
});
