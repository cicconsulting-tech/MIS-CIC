import { EXPECTED_ACTOR_HEADER } from "@cic/contracts";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/app/query-client";
import { denied, meData, openApp, type Replies, signedIn } from "../../../test/render-app";

const item = {
  id: "p1",
  code: "CIC-PRJ-2026-0001",
  type: "assessment",
  status: "running",
  startsOn: "2026-12-28",
  targetEndsOn: null,
  leadName: "Ketua Contoh",
};
const members = [
  { name: "Ketua Contoh", role: "lead", origin: "regional", joinedOn: "2026-12-27" },
  { name: "Anggota Contoh", role: "consultant", origin: "regional", joinedOn: "2026-12-27" },
];
const SECRET = "Pemilik Rahasia";
const identity = { ownerName: SECRET, ownerPhoneE164: "+6281200000001", ownerPosition: null };
const CLIENT = "/api/v1/projects/p1/client";
const shared = () => Response.json({ data: { groups: { identity } } });
const page = (data: object[] = [item], scope = "assigned") =>
  Response.json({ scope, data, meta: { page: 1, pageSize: 25, total: data.length } });
const open = (path: string, replies: Replies = {}, client = createQueryClient()) => {
  openApp(
    path,
    {
      ...signedIn("projects.read:assigned"),
      "GET /api/v1/projects": () => page(),
      "GET /api/v1/projects/p1": () =>
        Response.json({ data: { scope: "assigned", ...item, members } }),
      [`GET ${CLIENT}`]: shared,
      ...replies,
    },
    client,
  );
  return client;
};
const reads = () => vi.mocked(fetch).mock.calls.filter(([url]) => url === CLIENT);
const show = async () => userEvent.click(await screen.findByRole("button", { name: "Lihat data" }));
const cached = (client: ReturnType<typeof createQueryClient>) =>
  JSON.stringify(
    client
      .getQueryCache()
      .getAll()
      .map(({ state }) => state.data),
  );

describe("Proyek Saya", () => {
  it("menampilkan proyek yang diikuti, dan menunya hanya untuk anggota proyek", async () => {
    open("/app/proyek-saya");
    expect(await screen.findByRole("link", { name: item.code })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Proyek Saya" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Proyek" })).toBeNull();
  });

  it("belum mengikuti proyek: keadaannya dijelaskan", async () => {
    open("/app/proyek-saya", { "GET /api/v1/projects": () => page([]) });
    expect(await screen.findByText("Anda belum menjadi anggota proyek mana pun.")).toBeTruthy();
  });

  it("Tim Pusat dan yang tanpa izin tidak membuka layar ini", async () => {
    openApp("/app/proyek-saya", signedIn("projects.read"));
    expect(await screen.findByText("Tidak punya akses")).toBeTruthy();
  });

  it("jawaban yang membawa data Tim Pusat ditolak, bukan ditampilkan", async () => {
    const central = {
      name: "Nama Bocor",
      statusReason: null,
      client: { id: "c1", businessName: "Usaha Bocor", isClosed: false },
    };
    open("/app/proyek-saya", { "GET /api/v1/projects": () => page([{ ...item, central }]) });
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(document.body.textContent).not.toContain("Bocor");
  });

  it("data klien dimuat hanya sesudah diminta, atas nama pembuka layarnya", async () => {
    open("/app/proyek-saya/p1");
    expect(await screen.findByText("Anggota Contoh")).toBeTruthy();
    expect(reads()).toHaveLength(0);
    await show();
    const section = await screen.findByRole("region", { name: "Pemilik" });
    expect(within(section).getByText(SECRET)).toBeTruthy();
    expect(new Headers(reads()[0]?.[1]?.headers).get(EXPECTED_ACTOR_HEADER)).toBe("u1");
    expect(screen.queryByRole("region", { name: "Keuangan" })).toBeNull();
  });

  it("tanpa delegasi: keadaannya jelas, dan proyeknya tetap terbaca", async () => {
    open("/app/proyek-saya/p1", {
      [`GET ${CLIENT}`]: () => denied(404, "NOT_FOUND", "Belum ada."),
    });
    await show();
    expect(await screen.findByText("Tidak ada data klien yang dibagikan kepada Anda")).toBeTruthy();
    expect(screen.getByText("Anggota Contoh")).toBeTruthy();
  });

  it("jawaban yang memuat keuangan ditolak seluruhnya", async () => {
    const financial = { revenueRange: { id: "r", label: "Omzet Bocor" }, capitalSource: null };
    open("/app/proyek-saya/p1", {
      [`GET ${CLIENT}`]: () => Response.json({ data: { groups: { identity, financial } } }),
    });
    await show();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Omzet Bocor|Pemilik Rahasia/);
  });

  it("menutup data dan menutup panel membuangnya dari cache", async () => {
    const client = open("/app/proyek-saya/p1");
    await show();
    await screen.findByText(SECRET);
    await userEvent.click(screen.getByRole("button", { name: "Tutup data" }));
    expect(screen.queryByText(SECRET)).toBeNull();
    await waitFor(() => expect(cached(client)).not.toContain(SECRET));
    await show();
    await screen.findByText(SECRET);
    await userEvent.click(screen.getByRole("button", { name: "Tutup" }));
    await waitFor(() => expect(cached(client)).not.toContain(SECRET));
  });

  it.each([
    ["akses dicabut", () => denied(404, "NOT_FOUND", "Belum ada.")],
    ["izin dicabut", () => denied(403, "FORBIDDEN", "Tidak boleh.")],
    ["pemeriksaan ulang gagal", () => denied(500, "INTERNAL", "Gangguan.")],
  ])("%s selagi terbuka: data lama hilang dari layar", async (_, refusal) => {
    let refused = false;
    const client = open("/app/proyek-saya/p1", {
      [`GET ${CLIENT}`]: () => (refused ? refusal() : shared()),
    });
    await show();
    await screen.findByText(SECRET);
    refused = true;
    await act(async () => void client.refetchQueries({ queryKey: ["projects", "client"] }));
    await waitFor(() => expect(screen.queryByText(SECRET)).toBeNull());
    if (_ !== "pemeriksaan ulang gagal") expect(cached(client)).not.toContain(SECRET);
  });

  it("dikeluarkan dari proyek selagi terbuka: rincian dan data kliennya hilang", async () => {
    let gone = false;
    const client = open("/app/proyek-saya/p1", {
      "GET /api/v1/projects/p1": () =>
        gone
          ? denied(404, "NOT_FOUND", "Tidak ditemukan.")
          : Response.json({ data: { scope: "assigned", ...item, members } }),
    });
    await show();
    await screen.findByText(SECRET);
    gone = true;
    await act(async () => void client.refetchQueries({ queryKey: ["projects", "detail"] }));
    expect(await screen.findByText("Proyek ini tidak tersedia untuk Anda")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Pemilik Rahasia|Anggota Contoh/);
    await waitFor(() => expect(cached(client)).not.toContain(SECRET));
  });

  it("akun berganti: jawaban terlambat milik akun lama tidak pernah tampil atau tersimpan", async () => {
    const late = Promise.withResolvers<Response>();
    const client = open("/app/proyek-saya/p1", { [`GET ${CLIENT}`]: () => late.promise });
    await show();
    await waitFor(() => expect(reads()).toHaveLength(1));
    await act(async () =>
      client.setQueryData(["me"], { data: meData("u2", "Budi", ["projects.read:assigned"]) }),
    );
    await act(async () => late.resolve(shared()));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(document.body.textContent).not.toContain(SECRET);
    expect(cached(client)).not.toContain(SECRET);
    // Akun baru tidak otomatis membuka data klien.
    expect(reads()).toHaveLength(1);
  });

  it("server menyatakan akunnya berganti: data yang terbuka dibuang", async () => {
    let switched = false;
    const client = open("/app/proyek-saya/p1", {
      [`GET ${CLIENT}`]: () => (switched ? denied(409, "ACTOR_MISMATCH", "Berganti.") : shared()),
    });
    await show();
    await screen.findByText(SECRET);
    switched = true;
    await act(async () => void client.refetchQueries({ queryKey: ["projects", "client"] }));
    await waitFor(() => expect(screen.queryByText(SECRET)).toBeNull());
    await waitFor(() => expect(cached(client)).not.toContain(SECRET));
  });
});
