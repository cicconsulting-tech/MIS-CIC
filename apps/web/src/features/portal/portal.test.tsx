import { sessionPageSchema } from "@cic/contracts";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/app/query-client";
import { meData, openApp } from "../../../test/render-app";

const member = meData("m1", "Member Contoh", ["portal.profile:own"], ["Member"], "member");
const internal = meData("i1", "Alya", []);

describe("portal Member", () => {
  it("pintu Member mengarah ke OAuth Member", async () => {
    openApp("/portal/masuk", {
      "GET /auth/options": () => Response.json({ data: { google: true, localUsers: [] } }),
    });
    expect(
      (await screen.findByRole("link", { name: "Masuk dengan Google" })).getAttribute("href"),
    ).toBe("/auth/google/start?door=member");
    expect(screen.getByRole("link", { name: "Tim & Konsultan" }).getAttribute("href")).toBe(
      "/app/masuk",
    );
  });

  it("member diarahkan dari dashboard internal ke portal", async () => {
    openApp("/app", { "GET /api/v1/me": () => Response.json({ data: member }) });
    await screen.findByRole("heading", { name: "Portal Member" });
    expect(screen.queryByRole("navigation", { name: "Menu utama" })).toBeNull();
  });

  it("melengkapi profil setelah login dengan email Google read-only dan tanpa data usaha", async () => {
    const user = userEvent.setup();
    let record = {
      id: "m1",
      name: "Member Contoh",
      email: "member@example.test",
      complete: false,
      phoneE164: null as string | null,
      provinceCode: null as string | null,
      cityCode: null as string | null,
      districtName: null,
      version: 1,
    };
    openApp("/portal/profil", {
      "GET /api/v1/me": () => Response.json({ data: member }),
      "GET /api/v1/portal/profile": () => Response.json({ data: record }),
      "GET /api/v1/regions/provinces": () =>
        Response.json({ data: [{ code: "32", name: "Jawa Barat" }] }),
      "GET /api/v1/regions/cities": () =>
        Response.json({ data: [{ code: "3201", provinceCode: "32", name: "Kabupaten Bogor" }] }),
      "PATCH /api/v1/portal/profile": () => {
        record = {
          ...record,
          phoneE164: "+6281200000001",
          provinceCode: "32",
          cityCode: "3201",
          complete: true,
          version: 2,
        };
        return Response.json({ data: record });
      },
    });
    expect((await screen.findByLabelText("Email Google")).hasAttribute("readonly")).toBe(true);
    expect(screen.queryByLabelText(/nama usaha/i)).toBeNull();
    await user.type(screen.getByLabelText("WhatsApp"), "+6281200000001");
    await screen.findByRole("option", { name: "Jawa Barat" });
    await user.selectOptions(screen.getByLabelText("Provinsi"), "32");
    await screen.findByRole("option", { name: "Kabupaten Bogor" });
    await user.selectOptions(screen.getByLabelText("Kota atau kabupaten"), "3201");
    await user.click(screen.getByRole("button", { name: "Simpan profil" }));
    await screen.findByText("Profil dasar lengkap.");
    const patch = vi.mocked(fetch).mock.calls.find(([, options]) => options?.method === "PATCH");
    expect(new Headers(patch?.[1]?.headers).get("X-Expected-Actor")).toBe("m1");
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({
      name: "Member Contoh",
      phoneE164: "+6281200000001",
      provinceCode: "32",
      cityCode: "3201",
      districtName: null,
      version: 1,
    });
  });

  it("pergantian sesi Member ke internal membuang respons Perangkat yang terlambat", async () => {
    const client = createQueryClient();
    const pending = Promise.withResolvers<Response>();
    openApp(
      "/portal/perangkat",
      {
        "GET /api/v1/me": () => Response.json({ data: member }),
        "GET /api/v1/me/sessions": () => pending.promise,
      },
      client,
    );
    await screen.findByRole("heading", { name: "Perangkat masuk" });
    await waitFor(() => {
      const request = vi
        .mocked(fetch)
        .mock.calls.find(([url]) => String(url).includes("/me/sessions"));
      expect(new Headers(request?.[1]?.headers).get("X-Expected-Actor")).toBe("m1");
    });
    await act(async () => client.setQueryData(["me"], { data: internal }));
    await screen.findByRole("heading", { name: "Selamat datang, Alya" });
    await act(async () =>
      pending.resolve(
        Response.json(
          sessionPageSchema.parse({
            data: [
              {
                id: `1.${"A".repeat(43)}`,
                current: true,
                browser: "Perangkat Member Lama",
                os: null,
                createdAt: 1000,
                lastSeenAt: 1000,
              },
            ],
            meta: { page: 1, pageSize: 25, total: 1 },
          }),
        ),
      ),
    );
    expect(screen.queryByRole("heading", { name: "Perangkat masuk" })).toBeNull();
    expect(screen.queryByText("Perangkat Member Lama")).toBeNull();
    expect(JSON.stringify(client.getQueriesData({}))).not.toContain("Perangkat Member Lama");
  });
});
