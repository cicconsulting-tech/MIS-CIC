import { act, screen } from "@testing-library/react";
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

  it("pergantian sesi Member ke internal menutup Perangkat portal", async () => {
    const client = createQueryClient();
    openApp(
      "/portal/perangkat",
      {
        "GET /api/v1/me": () => Response.json({ data: member }),
        "GET /api/v1/me/sessions": () =>
          Response.json({ data: [], meta: { page: 1, pageSize: 25, total: 0 } }),
      },
      client,
    );
    await screen.findByRole("heading", { name: "Perangkat masuk" });
    const request = vi
      .mocked(fetch)
      .mock.calls.find(([url]) => String(url).includes("/me/sessions"));
    expect(new Headers(request?.[1]?.headers).get("X-Expected-Actor")).toBe("m1");
    await act(async () => client.setQueryData(["me"], { data: internal }));
    await screen.findByRole("heading", { name: "Selamat datang, Alya" });
    expect(screen.queryByRole("heading", { name: "Perangkat masuk" })).toBeNull();
  });
});
