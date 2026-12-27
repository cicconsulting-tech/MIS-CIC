import { sessionPageSchema } from "@cic/contracts";
import { act, screen, waitFor } from "@testing-library/react";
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
    expect(screen.getByRole("link", { name: "Internal" }).getAttribute("href")).toBe("/app/masuk");
  });

  it("member diarahkan dari dashboard internal ke portal", async () => {
    openApp("/app", { "GET /api/v1/me": () => Response.json({ data: member }) });
    await screen.findByRole("heading", { name: "Portal Member" });
    expect(screen.queryByRole("navigation", { name: "Menu utama" })).toBeNull();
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
