import { EXPECTED_ACTOR_HEADER } from "@cic/contracts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { denied, openApp, type Replies, signedIn } from "../../../test/render-app";

const item = {
  id: "p1",
  code: "CIC-PRJ-2026-0001",
  type: "assessment",
  status: "preparation",
  startsOn: null,
  targetEndsOn: "2027-01-31",
  leadName: "Ketua Contoh",
  central: {
    name: "Pra-assessment Contoh",
    statusReason: null,
    client: { id: "c1", businessName: "Usaha Contoh", isClosed: false },
  },
};
const members = [
  {
    name: "Ketua Contoh",
    role: "lead",
    origin: "regional",
    joinedOn: "2026-12-27",
    memberId: "m1",
  },
  {
    name: "Anggota Contoh",
    role: "consultant",
    origin: "central",
    joinedOn: "2026-12-27",
    memberId: "m2",
  },
];
const manage = { version: 3, nextStatuses: ["running", "cancelled"] };
const page = (scope = "all") =>
  Response.json({ scope, data: [item], meta: { page: 1, pageSize: 25, total: 1 } });
const open = (
  path: string,
  replies: Replies = {},
  permissions = ["projects.read", "projects.manage"],
) =>
  openApp(path, {
    ...signedIn(...permissions),
    "GET /api/v1/projects": () => page(),
    "GET /api/v1/projects/p1": () =>
      Response.json({ data: { scope: "all", ...item, members, manage } }),
    "GET /api/v1/projects/form-options": () =>
      Response.json({
        data: {
          clients: [
            { id: "c1", code: "CIC-C-0001", businessName: "Usaha Contoh", hasMember: false },
          ],
          notReady: [],
        },
      }),
    "GET /api/v1/consultants/filter-options": () =>
      Response.json({
        data: [
          { id: "e1", set: "expertise", label: "Keuangan Syariah" },
          { id: "s1", set: "class_origin", label: "Kelas Contoh" },
        ],
      }),
    "GET /api/v1/regions/provinces": () =>
      Response.json({ data: [{ code: "32", name: "Jawa Barat" }] }),
    "GET /api/v1/projects/member-options": () =>
      Response.json({
        data: [
          { userId: "k1", name: "Konsultan Satu", origin: "regional" },
          { userId: "k2", name: "Konsultan Dua", origin: "regional" },
        ],
        notReady: [],
      }),
    ...replies,
  });
const sent = (path: string) => {
  const calls = vi
    .mocked(fetch)
    .mock.calls.filter(([url, init]) => url === path && init?.method !== "GET");
  return calls.map(([, init]) => ({
    body: JSON.parse(String(init?.body)),
    actor: new Headers(init?.headers).get(EXPECTED_ACTOR_HEADER),
  }));
};
const version = () => Response.json({ data: { version: 4 } });

describe("Proyek", () => {
  it("menampilkan daftar, dan kata pencarian tidak masuk ke alamat halaman", async () => {
    const router = open("/app/proyek");
    expect(await screen.findByRole("link", { name: "Pra-assessment Contoh" })).toBeTruthy();
    expect(screen.getByText("Usaha Contoh")).toBeTruthy();
    await userEvent.type(screen.getByRole("searchbox"), "usaha");
    await waitFor(() =>
      expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("q=usaha"))).toBe(
        true,
      ),
    );
    expect(router.state.location.search).toBe("");
  });

  it("tanpa izin mengelola tidak ada tombol tindakan", async () => {
    open(
      "/app/proyek/p1",
      {
        "GET /api/v1/projects/p1": () =>
          Response.json({
            data: {
              scope: "all",
              ...item,
              members: members.map(({ memberId: _, ...rest }) => rest),
            },
          }),
      },
      ["projects.read"],
    );
    const panel = await screen.findByRole("dialog");
    await within(panel).findByText("Anggota Contoh");
    expect(
      within(panel)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Tutup"]);
    expect(screen.queryByRole("button", { name: "Proyek" })).toBeNull();
  });

  it("cakupan selain all tidak membuka halaman ini", async () => {
    open("/app/proyek", {}, ["projects.read:own"]);
    await screen.findByRole("heading", { level: 1 });
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("/projects"))).toBe(
      false,
    );
  });

  it("jawaban dengan cakupan lain ditolak, bukan ditampilkan", async () => {
    open("/app/proyek", { "GET /api/v1/projects": () => page("assigned") });
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByText("Usaha Contoh")).toBeNull();
  });

  it("membuat proyek, dan mencoba lagi memakai ID permintaan yang sama", async () => {
    let attempts = 0;
    const router = open("/app/proyek", {
      "POST /api/v1/projects": () => {
        attempts += 1;
        return attempts === 1
          ? denied(400, "VALIDATION_FAILED", "Periksa.", { clientId: "Pilih klien yang Layak." })
          : Response.json(
              { data: { status: "created", id: "p1", code: item.code } },
              { status: 201 },
            );
      },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Proyek" }));
    const save = () => userEvent.click(screen.getByRole("button", { name: "Buat proyek" }));
    await screen.findByRole("option", { name: "Usaha Contoh (CIC-C-0001)" });
    await save();
    expect(sent("/api/v1/projects")).toHaveLength(0);
    await userEvent.selectOptions(screen.getByLabelText("Klien"), "c1");
    await userEvent.type(screen.getByLabelText("Nama proyek"), "Proyek Baru");
    await userEvent.selectOptions(screen.getByLabelText("Ketua"), "k1");
    await save();
    expect(await screen.findByText("Pilih klien yang Layak.")).toBeTruthy();
    await save();
    await waitFor(() => expect(router.state.location.pathname).toBe("/app/proyek/p1"));
    const [first, second] = sent("/api/v1/projects");
    expect(first).toEqual(second);
    expect(first).toMatchObject({
      actor: "u1",
      body: {
        type: "assessment",
        clientId: "c1",
        name: "Proyek Baru",
        leadUserId: "k1",
        startsOn: null,
      },
    });
  });

  it("tanpa klien Layak dan konsultan siap, formulirnya menjelaskan sebab dan tempat memperbaikinya", async () => {
    open("/app/proyek", {
      "GET /api/v1/projects/form-options": () =>
        Response.json({
          data: {
            clients: [],
            notReady: [
              {
                id: "c2",
                code: "CIC-C-0002",
                businessName: "Usaha Member",
                hasMember: true,
                reason: "needs_data",
              },
            ],
          },
        }),
      "GET /api/v1/projects/member-options": () =>
        Response.json({
          data: [],
          notReady: [{ consultantId: "p9", name: "Konsultan Baru", reason: "account_disabled" }],
        }),
    });
    await userEvent.click(await screen.findByRole("button", { name: "Proyek" }));
    const client = await screen.findByRole("link", { name: "Usaha Member (CIC-C-0002) · Member" });
    expect(client.getAttribute("href")).toBe("/app/klien/c2");
    expect(client.getAttribute("target")).toBe("_blank");
    expect(client.closest("details")?.open).toBe(true);
    expect(client.closest("li")?.textContent).toContain("Kelayakannya belum dinilai");
    const [consultant] = await screen.findAllByRole("link", { name: "Konsultan Baru" });
    expect(consultant?.getAttribute("href")).toBe("/app/konsultan/p9");
    expect(consultant?.closest("li")?.textContent).toContain("Akunnya nonaktif");
  });

  it("memilih tim sekaligus; satu orang tidak bisa memegang dua peran", async () => {
    open("/app/proyek", {
      "POST /api/v1/projects": () =>
        Response.json({ data: { status: "created", id: "p1", code: item.code } }, { status: 201 }),
    });
    await userEvent.click(await screen.findByRole("button", { name: "Proyek" }));
    await screen.findByRole("option", { name: "Usaha Contoh (CIC-C-0001)" });
    await userEvent.selectOptions(screen.getByLabelText("Klien"), "c1");
    await userEvent.type(screen.getByLabelText("Nama proyek"), "Proyek Baru");
    await userEvent.selectOptions(screen.getByLabelText("Ketua"), "k1");

    await userEvent.click(screen.getByRole("button", { name: "Tambah anggota tim" }));
    await waitFor(() =>
      expect(screen.getAllByRole("option", { name: "Konsultan Dua (Daerah)" })).toHaveLength(2),
    );
    await userEvent.selectOptions(screen.getByLabelText("Tambah anggota"), "k1");
    expect(
      await screen.findByText("Konsultan Satu (Daerah) sudah ada di proyek ini."),
    ).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText("Tambah anggota"), "k2");
    const team = screen.getByRole("list", { name: "Anggota yang dipilih" });
    expect(within(team).getAllByRole("listitem")).toHaveLength(1);
    await userEvent.click(
      within(team).getByRole("button", { name: "Keluarkan Konsultan Dua (Daerah) dari tim" }),
    );
    expect(screen.queryByRole("list", { name: "Anggota yang dipilih" })).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("Tambah anggota"), "k2");

    await userEvent.click(screen.getByRole("button", { name: "Buat proyek" }));
    await waitFor(() => expect(sent("/api/v1/projects")).toHaveLength(1));
    expect(sent("/api/v1/projects")[0]?.body).toMatchObject({
      leadUserId: "k1",
      members: [{ userId: "k2", role: "consultant" }],
    });
  });

  it("ketua yang diganti menjadi orang yang sudah di tim ditahan sebelum dikirim", async () => {
    open("/app/proyek");
    await userEvent.click(await screen.findByRole("button", { name: "Proyek" }));
    await screen.findByRole("option", { name: "Usaha Contoh (CIC-C-0001)" });
    await userEvent.selectOptions(screen.getByLabelText("Klien"), "c1");
    await userEvent.type(screen.getByLabelText("Nama proyek"), "Proyek Baru");
    await userEvent.click(screen.getByRole("button", { name: "Tambah anggota tim" }));
    await waitFor(() =>
      expect(screen.getAllByRole("option", { name: "Konsultan Dua (Daerah)" })).toHaveLength(2),
    );
    await userEvent.selectOptions(screen.getByLabelText("Tambah anggota"), "k2");
    await userEvent.selectOptions(screen.getByLabelText("Ketua"), "k2");
    await userEvent.click(screen.getByRole("button", { name: "Buat proyek" }));
    expect(
      await screen.findByText("Satu orang hanya memegang satu peran di satu proyek."),
    ).toBeTruthy();
    expect(sent("/api/v1/projects")).toHaveLength(0);
  });

  it("dari rincian klien: kliennya sudah terpilih, dan menutup formulir membersihkan alamat", async () => {
    const router = open("/app/proyek?buat=CIC-C-0001");
    await waitFor(() =>
      expect((screen.getByLabelText("Klien") as HTMLSelectElement).value).toBe("c1"),
    );
    await userEvent.click(screen.getByRole("button", { name: "Batal" }));
    expect(router.state.location.search).toBe("");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("proyek satu klien disaring di server, dan bisa dilepas", async () => {
    const router = open("/app/proyek?klien=c1");
    await screen.findByText("Menampilkan proyek satu klien.");
    const asked = () =>
      vi
        .mocked(fetch)
        .mock.calls.map(([url]) => String(url))
        .filter((url) => url.startsWith("/api/v1/projects?"));
    expect(asked().at(-1)).toContain("clientId=c1");
    await userEvent.click(screen.getByRole("button", { name: "Tampilkan semua" }));
    await waitFor(() => expect(asked().at(-1)).not.toContain("clientId"));
    expect(router.state.location.search).toBe("");
  });

  it("membatalkan butuh alasan, dan mengirim versinya", async () => {
    open("/app/proyek/p1", { "POST /api/v1/projects/p1/status": version });
    await userEvent.click(await screen.findByRole("button", { name: "Batalkan" }));
    await userEvent.click(screen.getByRole("button", { name: "Jadikan Dibatalkan" }));
    expect((await screen.findByRole("alert")).textContent).toContain("alasan");
    await userEvent.type(screen.getByLabelText("Alasan"), "Klien mundur");
    await userEvent.click(screen.getByRole("button", { name: "Jadikan Dibatalkan" }));
    expect(await screen.findByText("Status proyek: Dibatalkan.")).toBeTruthy();
    expect(sent("/api/v1/projects/p1/status")).toEqual([
      { actor: "u1", body: { version: 3, status: "cancelled", reason: "Klien mundur" } },
    ]);
  });

  it("ketua tidak punya tombol Keluarkan; anggota dikeluarkan lewat keanggotaannya", async () => {
    open("/app/proyek/p1", { "POST /api/v1/projects/p1/members/m2/remove": version });
    await userEvent.click(await screen.findByRole("button", { name: "Keluarkan Anggota Contoh" }));
    expect(screen.queryByRole("button", { name: "Keluarkan Ketua Contoh" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Keluarkan" }));
    expect(await screen.findByText("Anggota dikeluarkan.")).toBeTruthy();
  });

  it("mengganti ketua menyebut nasib ketua lama", async () => {
    open("/app/proyek/p1", { "POST /api/v1/projects/p1/lead": version });
    await userEvent.click(await screen.findByRole("button", { name: "Ganti ketua" }));
    await screen.findByRole("option", { name: "Konsultan Satu (Daerah)" });
    await userEvent.selectOptions(screen.getByLabelText("Ketua baru"), "k1");
    await userEvent.selectOptions(screen.getByLabelText(/Sesudah diganti, Ketua Contoh/), "leave");
    const dialogs = screen.getAllByRole("dialog");
    await userEvent.click(
      within(dialogs.at(-1) as HTMLElement).getByRole("button", { name: "Ganti ketua" }),
    );
    expect(await screen.findByText("Ketua proyek diganti.")).toBeTruthy();
    expect(sent("/api/v1/projects/p1/lead")[0]?.body).toEqual({
      version: 3,
      userId: "k1",
      previousLead: "leave",
    });
  });

  describe("saringan pemilih konsultan", () => {
    const asked = () =>
      vi
        .mocked(fetch)
        .mock.calls.map(([url]) => new URL(String(url), "http://contoh.test"))
        .filter(({ pathname }) => pathname === "/api/v1/projects/member-options")
        .map(({ searchParams }) => Object.fromEntries(searchParams));

    it("expertise dan wilayah tugas dikirim bersama, dan pilihan orangnya tetap", async () => {
      open("/app/proyek", {
        "GET /api/v1/projects/member-options": () => {
          return Response.json({
            data: asked().at(-1)?.province
              ? []
              : [{ userId: "k1", name: "Konsultan Satu", origin: "regional" }],
            notReady: [],
          });
        },
      });
      await userEvent.click(await screen.findByRole("button", { name: "Proyek" }));
      await screen.findByRole("option", { name: "Konsultan Satu (Daerah)" });
      expect(asked().at(-1)).toEqual({ role: "lead", q: "" });
      const expertise = screen.getByLabelText("Expertise");
      await within(expertise).findByRole("option", { name: "Keuangan Syariah" });
      expect(within(expertise).queryByRole("option", { name: "Kelas Contoh" })).toBeNull();
      await userEvent.selectOptions(screen.getByLabelText("Ketua"), "k1");
      await userEvent.selectOptions(expertise, "e1");
      await screen.findByRole("option", { name: "Jawa Barat" });
      await userEvent.selectOptions(screen.getByLabelText("Wilayah tugas"), "32");
      await waitFor(() =>
        expect(asked().at(-1)).toEqual({ role: "lead", q: "", expertise: "e1", province: "32" }),
      );
      expect((screen.getByLabelText("Ketua") as HTMLSelectElement).value).toBe("k1");
    });

    it("peran QA tidak punya saringan, dan tidak mengirim yang sempat dipilih", async () => {
      open("/app/proyek/p1");
      await userEvent.click(await screen.findByRole("button", { name: "Tambah anggota" }));
      await screen.findByRole("option", { name: "Keuangan Syariah" });
      await userEvent.selectOptions(screen.getByLabelText("Expertise"), "e1");
      await userEvent.selectOptions(screen.getByLabelText("Peran"), "qa");
      expect(screen.queryByLabelText("Expertise")).toBeNull();
      expect(screen.queryByLabelText("Wilayah tugas")).toBeNull();
      await waitFor(() => expect(asked().at(-1)).toEqual({ role: "qa", q: "" }));
    });

    it("daftar expertise gagal dimuat: ada penjelasan, dan orangnya tetap bisa dipilih", async () => {
      open("/app/proyek", {
        "GET /api/v1/consultants/filter-options": () => denied(500, "INTERNAL", "Gagal memuat."),
      });
      await userEvent.click(await screen.findByRole("button", { name: "Proyek" }));
      expect(await screen.findByRole("alert")).toBeTruthy();
      expect(await screen.findByRole("option", { name: "Konsultan Satu (Daerah)" })).toBeTruthy();
    });
  });

  it("versi usang: isian dan versinya tetap, dengan penjelasan", async () => {
    open("/app/proyek/p1", {
      "PATCH /api/v1/projects/p1": () => denied(409, "STALE_VERSION", "Berubah."),
    });
    await userEvent.click(await screen.findByRole("button", { name: "Ubah" }));
    await userEvent.type(screen.getByLabelText("Nama proyek"), " X");
    await userEvent.click(screen.getByRole("button", { name: "Simpan" }));
    expect((await screen.findByRole("alert")).textContent).toContain("diubah orang lain");
    expect((screen.getByLabelText("Nama proyek") as HTMLInputElement).value).toBe(
      "Pra-assessment Contoh X",
    );
  });

  it("akun berganti: dialog dan data klien dibuang", async () => {
    open("/app/proyek/p1", {
      "POST /api/v1/projects/p1/status": () => denied(409, "ACTOR_MISMATCH", "Berganti."),
    });
    await userEvent.click(await screen.findByRole("button", { name: "Mulai" }));
    await userEvent.click(screen.getByRole("button", { name: "Jadikan Berjalan" }));
    expect(await screen.findByText(/Akun yang masuk berubah/)).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Jadikan Berjalan" })).toBeNull(),
    );
    expect(sent("/api/v1/projects/p1/status")).toHaveLength(1);
  });

  it("akses dicabut saat dimuat ulang: rincian lama hilang (P12)", async () => {
    let gone = false;
    open("/app/proyek/p1", {
      "GET /api/v1/projects/p1": () =>
        gone
          ? denied(404, "NOT_FOUND", "Proyek ini tidak ditemukan.")
          : Response.json({ data: { scope: "all", ...item, members, manage } }),
      "POST /api/v1/projects/p1/status": () => {
        gone = true;
        return denied(404, "NOT_FOUND", "Proyek ini tidak ditemukan.");
      },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Mulai" }));
    await userEvent.click(screen.getByRole("button", { name: "Jadikan Berjalan" }));
    await waitFor(() => expect(screen.queryByText("Anggota Contoh")).toBeNull());
  });

  describe("akses data klien", () => {
    const delegation = { groups: ["business"], reason: "Alasan lama", grantedOn: "2026-12-27" };
    const team = [
      { ...members[0], delegation: null },
      { ...members[1], delegation },
      { name: "QA Contoh", role: "qa", origin: "central", joinedOn: "2026-12-27", memberId: "m3" },
    ];
    const withAccess = (replies: Replies = {}) =>
      open("/app/proyek/p1", {
        "GET /api/v1/projects/p1": () =>
          Response.json({ data: { scope: "all", ...item, members: team, manage } }),
        ...replies,
      });

    it("menampilkan akses setiap orang; QA tidak punya tombolnya, dan keuangan tidak ditawarkan", async () => {
      withAccess();
      expect(await screen.findByText("Akses data klien: tidak ada")).toBeTruthy();
      expect(screen.getByText("Akses data klien: Profil usaha")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Atur akses data QA Contoh" })).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: "Atur akses data Ketua Contoh" }));
      const boxes = screen.getAllByRole("checkbox") as HTMLInputElement[];
      expect(boxes.map((box) => [box.value, box.checked])).toEqual(
        ["identity", "business", "staffing", "operations", "performance"].map((group) => [
          group,
          false,
        ]),
      );
    });

    it("mengubah akses mengirim seluruh kelompok, alasan, dan versinya", async () => {
      withAccess({ "PUT /api/v1/projects/p1/members/m2/delegation": version });
      await userEvent.click(
        await screen.findByRole("button", { name: "Atur akses data Anggota Contoh" }),
      );
      expect((screen.getByLabelText("Profil usaha") as HTMLInputElement).checked).toBe(true);
      await userEvent.click(screen.getByLabelText("SDM"));
      await userEvent.click(screen.getByRole("button", { name: "Simpan akses" }));
      expect((await screen.findByRole("alert")).textContent).toContain("alasan");
      await userEvent.type(screen.getByLabelText("Alasan"), "Menyiapkan IBC");
      await userEvent.click(screen.getByRole("button", { name: "Simpan akses" }));
      expect(await screen.findByText("Akses data klien disimpan.")).toBeTruthy();
      expect(sent("/api/v1/projects/p1/members/m2/delegation")).toEqual([
        {
          actor: "u1",
          body: { version: 3, groups: ["business", "staffing"], reason: "Menyiapkan IBC" },
        },
      ]);
    });

    it("tanpa pilihan berarti mencabut, dan tetap wajib beralasan", async () => {
      withAccess({ "PUT /api/v1/projects/p1/members/m2/delegation": version });
      await userEvent.click(
        await screen.findByRole("button", { name: "Atur akses data Anggota Contoh" }),
      );
      await userEvent.click(screen.getByLabelText("Profil usaha"));
      await userEvent.type(screen.getByLabelText("Alasan"), "Tugas selesai");
      await userEvent.click(screen.getByRole("button", { name: "Cabut akses" }));
      expect(await screen.findByText("Akses data klien dicabut.")).toBeTruthy();
      expect(sent("/api/v1/projects/p1/members/m2/delegation")[0]?.body.groups).toEqual([]);
    });
  });
});
