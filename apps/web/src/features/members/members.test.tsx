import { EXPECTED_ACTOR_HEADER } from "@cic/contracts";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/app/query-client";
import { denied, meData, openApp, type Replies } from "../../../test/render-app";

const MARKETING = ["members.read"];
const MANAGER = ["members.read", "members.contact.read", "members.manage"];
const base = {
  name: "Andi Contoh",
  phoneE164: "+6281200000001",
  businessName: "Toko Contoh",
  sector: "Perdagangan",
  city: "Kabupaten Bogor",
  province: "Jawa Barat",
  status: "active" as "active" | "disabled",
};
const full = {
  ...base,
  id: "m1",
  version: 3,
  email: "andi@contoh.test",
  districtName: "Cibinong",
  businessAddress: null,
  registeredOn: "2026-12-28",
};
const EMPTY = { phoneE164: null, businessName: null, sector: null, city: null, province: null };
const rows = (view: "full" | "limited", data: object[]) =>
  Response.json({ view, data, meta: { page: 1, pageSize: 25, total: data.length } });
const page = (view: "full" | "limited", members: object[]) =>
  rows(
    view,
    members.map((member) => ({ member, client: null, hasSamePhone: false })),
  );
const SEARCH = "/api/v1/member-directory/search";
const SETTINGS = "/app/member/pendaftaran";
const open = (permissions: string[], replies: Replies, path = "/app/member") => {
  const client = createQueryClient();
  openApp(
    path,
    {
      "GET /api/v1/me": () => Response.json({ data: meData("u1", "Alya", permissions) }),
      "GET /api/v1/regions/provinces": () =>
        Response.json({ data: [{ code: "32", name: "Jawa Barat" }] }),
      "GET /api/v1/members/filter-options": () =>
        Response.json({ data: { sectors: [{ id: "s1", label: "Perdagangan" }] } }),
      ...replies,
    },
    client,
  );
  return client;
};
const calls = (url: string) => vi.mocked(fetch).mock.calls.filter(([target]) => target === url);
const lastSearch = () => JSON.parse(String(calls(SEARCH).at(-1)?.[1]?.body));
const cached = (client: ReturnType<typeof createQueryClient>) =>
  JSON.stringify(
    client
      .getQueryCache()
      .getAll()
      .map(({ state }) => state.data),
  );

describe("Marketing", () => {
  it("kolom kosong hanya “—”, tanpa tanda kelengkapan, waktu, pengenal, atau tindakan", async () => {
    open(MARKETING, {
      [`POST ${SEARCH}`]: () => page("limited", [base, { ...base, name: "Budi", ...EMPTY }]),
    });
    const table = await screen.findByRole("table", { name: "Daftar member" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual(["Nama", "WA", "Usaha", "Jenis bisnis", "Kota", "Provinsi", "Status"]);
    const row = within(table).getByText("Budi").closest("tr") as HTMLElement;
    expect(within(row).getAllByText("—")).toHaveLength(5);
    expect(document.body.textContent).not.toMatch(/Belum diisi|lengkap|baru|mendaftar kapan/i);
    expect(screen.queryByRole("combobox", { name: "Urutkan" })).toBeNull();
    expect(screen.queryByRole("button", { name: /ktifkan/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Tambah Member" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Pengaturan pendaftaran" })).toBeNull();
  });

  it("urutan waktu daftar di alamat diabaikan", async () => {
    open(
      MARKETING,
      { [`POST ${SEARCH}`]: () => page("limited", [base]) },
      "/app/member?sort=createdAt%3Adesc",
    );
    await screen.findByText(base.name);
    expect(lastSearch().sort).toBe("name:asc");
  });

  it("jawaban yang membawa kolom terlarang ditolak seluruhnya, bukan ditampilkan", async () => {
    open(MARKETING, { [`POST ${SEARCH}`]: () => page("limited", [full]) });
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/andi@|Andi Contoh/);
  });
});

describe("Tim Pusat", () => {
  it("Tambah Member mengirim nama dan email saja serta menyegarkan daftar", async () => {
    let saved = false;
    open(MANAGER, {
      [`POST ${SEARCH}`]: () => page("full", saved ? [{ ...full, status: "disabled" }] : []),
      "POST /api/v1/members": () => {
        saved = true;
        return Response.json({ data: { id: full.id } }, { status: 201 });
      },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Tambah Member" }));
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.type(dialog.getByLabelText(/Nama lengkap/), full.name);
    await userEvent.type(dialog.getByLabelText(/Email Google/), full.email);
    await userEvent.click(dialog.getByRole("button", { name: "Tambah Member" }));
    expect(await screen.findByText("Member ditambahkan dengan status nonaktif.")).toBeTruthy();
    expect(await screen.findByText(full.email)).toBeTruthy();
    const [sent] = calls("/api/v1/members");
    expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ name: full.name, email: full.email });
    expect(new Headers(sent?.[1]?.headers).get(EXPECTED_ACTOR_HEADER)).toBe("u1");
  });

  it("pengelola registrasi melihat gate tertutup ketika prasyarat tidak terpenuhi", async () => {
    const path = "/api/v1/members/registration-policy";
    open(
      [...MANAGER, "registration.manage"],
      {
        [`POST ${SEARCH}`]: () => page("full", []),
        [`GET ${path}`]: () =>
          Response.json({
            data: {
              isOpen: false,
              consentVersion: null,
              version: 1,
              allowedConsentVersions: [],
              turnstileSiteKey: null,
            },
          }),
      },
      SETTINGS,
    );
    const dialog = within(await screen.findByRole("dialog"));
    const button = await dialog.findByRole("button", { name: "Buka pendaftaran" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(calls(path)).toHaveLength(1);
    expect(new Headers(calls(path)[0]?.[1]?.headers).get(EXPECTED_ACTOR_HEADER)).toBe("u1");
  });

  it("membuka pendaftaran hanya sesudah challenge, dan gagal berarti challenge baru", async () => {
    const path = "/api/v1/members/registration-policy";
    const rendered: { sitekey: string; action: string }[] = [];
    /** Menyelesaikan challenge yang terakhir digambar. */
    let pass = (_token: string) => {};
    vi.stubGlobal("turnstile", {
      render: (
        _: HTMLElement,
        options: { sitekey: string; action: string; callback: (token: string) => void },
      ) => {
        rendered.push({ sitekey: options.sitekey, action: options.action });
        pass = options.callback;
        return "widget";
      },
      remove: vi.fn(),
    });
    let isOpen = false;
    const sent = () =>
      calls(path)
        .filter(([, init]) => init?.method === "PUT")
        .map(([, init]) => JSON.parse(String(init?.body)));
    open(
      [...MANAGER, "registration.manage"],
      {
        [`POST ${SEARCH}`]: () => page("full", []),
        [`GET ${path}`]: () =>
          Response.json({
            data: {
              isOpen,
              consentVersion: null,
              version: isOpen ? 2 : 1,
              allowedConsentVersions: ["v1"],
              turnstileSiteKey: "0xkunci",
            },
          }),
        [`PUT ${path}`]: () => {
          if (sent().length === 1)
            return denied(403, "FORBIDDEN", "Pemeriksaan keamanan tidak berhasil.");
          isOpen = true;
          return Response.json({ data: { isOpen, consentVersion: "v1", version: 2 } });
        },
      },
      SETTINGS,
    );
    const button = async () =>
      (await screen.findByRole("button", { name: "Buka pendaftaran" })) as HTMLButtonElement;
    expect((await button()).disabled).toBe(true);
    await userEvent.selectOptions(screen.getByLabelText(/Versi persetujuan/), "v1");
    await waitFor(() => expect(rendered.length).toBeGreaterThan(0));
    expect((await button()).disabled).toBe(true);
    act(() => pass("token-pertama"));
    expect((await button()).disabled).toBe(false);
    expect(rendered.at(-1)).toEqual({ sitekey: "0xkunci", action: "registration-gate-open" });

    const before = rendered.length;
    await userEvent.click(await button());
    expect(await screen.findByText("Pemeriksaan keamanan tidak berhasil.")).toBeTruthy();
    await waitFor(() => expect(rendered.length).toBeGreaterThan(before));
    expect((await button()).disabled).toBe(true);
    act(() => pass("token-kedua"));
    await userEvent.click(await button());
    expect(await screen.findByText("Pendaftaran dibuka.")).toBeTruthy();
    const [first, second] = sent();
    const change = { isOpen: true, version: 1, consentVersion: "v1" };
    expect(first).toEqual({ ...change, turnstileToken: "token-pertama" });
    expect(second).toEqual({ ...change, turnstileToken: "token-kedua" });
  });

  it("menutup pendaftaran tidak memakai challenge", async () => {
    const path = "/api/v1/members/registration-policy";
    const render = vi.fn();
    vi.stubGlobal("turnstile", { render, remove: vi.fn() });
    open(
      [...MANAGER, "registration.manage"],
      {
        [`POST ${SEARCH}`]: () => page("full", []),
        [`GET ${path}`]: () =>
          Response.json({
            data: {
              isOpen: true,
              consentVersion: "v1",
              version: 2,
              allowedConsentVersions: [],
              turnstileSiteKey: null,
            },
          }),
        [`PUT ${path}`]: () =>
          Response.json({ data: { isOpen: false, consentVersion: "v1", version: 3 } }),
      },
      SETTINGS,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Tutup pendaftaran" }));
    expect(await screen.findByText("Pendaftaran ditutup.")).toBeTruthy();
    const put = calls(path).find(([, init]) => init?.method === "PUT");
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({ isOpen: false, version: 2 });
    expect(render).not.toHaveBeenCalled();
  });

  it("dari daftar Member: status dan Batal di tempat, Turnstile hanya di halamannya", async () => {
    const render = vi.fn();
    vi.stubGlobal("turnstile", { render, remove: vi.fn() });
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    open([...MANAGER, "registration.manage"], {
      [`POST ${SEARCH}`]: () => page("full", []),
      "GET /api/v1/members/registration-policy": () =>
        Response.json({
          data: {
            isOpen: false,
            consentVersion: null,
            version: 1,
            allowedConsentVersions: ["v1"],
            turnstileSiteKey: "0xkunci",
          },
        }),
    });
    const opener = await screen.findByRole("button", { name: "Pengaturan pendaftaran" });
    await userEvent.click(opener);
    const dialog = within(await screen.findByRole("dialog"));
    // Link biasa: hanya dokumen yang dimuat dari alamat ini yang boleh memuat Turnstile.
    const next = await dialog.findByRole("link", { name: "Lanjut membuka" });
    expect(next.getAttribute("href")).toBe(SETTINGS);
    expect(dialog.queryByRole("combobox")).toBeNull();
    expect(dialog.queryByRole("button", { name: "Buka pendaftaran" })).toBeNull();
    await userEvent.click(dialog.getByRole("button", { name: "Batal" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(assign).not.toHaveBeenCalled();
    expect(render).not.toHaveBeenCalled();
  });

  it("alamat pengaturan ditolak tanpa izin mengelola pendaftaran", async () => {
    open(MANAGER, { [`POST ${SEARCH}`]: () => page("full", []) }, SETTINGS);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls(SEARCH)).toHaveLength(0);
  });

  it("melihat data lengkap dan “Belum diisi”; tanpa izin mengelola tidak ada tindakan", async () => {
    open(["members.read", "members.contact.read"], {
      [`POST ${SEARCH}`]: () => page("full", [{ ...full, ...EMPTY, districtName: null }]),
    });
    expect(await screen.findByText("andi@contoh.test")).toBeTruthy();
    expect(screen.getAllByText("Belum diisi")).toHaveLength(4);
    expect(screen.getByRole("combobox", { name: "Urutkan" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /ktifkan/ })).toBeNull();
  });

  it("mencari dan menyaring; kata pencarian tidak masuk alamat", async () => {
    const user = userEvent.setup();
    open(MANAGER, { [`POST ${SEARCH}`]: () => page("full", [full]) });
    await screen.findByText(full.name);
    await user.type(screen.getByRole("searchbox"), "Andi");
    await waitFor(() => expect(lastSearch().q).toBe("Andi"));
    await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "active");
    await user.selectOptions(screen.getByRole("combobox", { name: "Provinsi" }), "32");
    await user.selectOptions(screen.getByRole("combobox", { name: "Jenis bisnis" }), "s1");
    await waitFor(() =>
      expect(lastSearch()).toMatchObject({
        q: "Andi",
        status: "active",
        province: "32",
        sector: "s1",
      }),
    );
    expect(calls(SEARCH).every(([url]) => !String(url).includes("Andi"))).toBe(true);
  });

  it("menonaktifkan lewat konfirmasi, atas nama pembuka layar, lalu memuat ulang", async () => {
    let status: "active" | "disabled" = "active";
    open(MANAGER, {
      [`POST ${SEARCH}`]: () => page("full", [{ ...full, status }]),
      "POST /api/v1/members/m1/disable": () => {
        status = "disabled";
        return Response.json({ data: { id: "m1", version: 4 } });
      },
    });
    await userEvent.click(await screen.findByRole("button", { name: `Nonaktifkan ${full.name}` }));
    const dialog = await screen.findByRole("dialog");
    expect(calls("/api/v1/members/m1/disable")).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole("button", { name: "Nonaktifkan" }));
    expect(await screen.findByRole("button", { name: `Aktifkan ${full.name}` })).toBeTruthy();
    expect(screen.getByText("Member dinonaktifkan.")).toBeTruthy();
    const [sent] = calls("/api/v1/members/m1/disable");
    expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ version: 3 });
    expect(new Headers(sent?.[1]?.headers).get(EXPECTED_ACTOR_HEADER)).toBe("u1");
  });

  it("didahului orang lain: alasannya jelas, dan daftarnya dimuat ulang", async () => {
    open(MANAGER, {
      [`POST ${SEARCH}`]: () => page("full", [full]),
      "POST /api/v1/members/m1/disable": () => denied(409, "STALE_VERSION", "Usang."),
    });
    await userEvent.click(await screen.findByRole("button", { name: `Nonaktifkan ${full.name}` }));
    const before = calls(SEARCH).length;
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Nonaktifkan" }),
    );
    expect((await screen.findByRole("alert")).textContent).toMatch(/baru saja berubah/);
    await waitFor(() => expect(calls(SEARCH).length).toBeGreaterThan(before));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("Member dan klien", () => {
  const client = {
    id: "k1",
    code: "CIC-C-0001",
    businessName: "Katering Citra",
    ownerName: "Citra Contoh",
    ownerPhoneE164: "+6281200000009",
    sector: null,
    city: "Kota Bandung",
    province: "Jawa Barat",
    pic: null,
    stage: { key: "lead_in", label: "Lead masuk" },
    archivedAt: null,
  };
  const STAGES = {
    "GET /api/v1/clients/filter-options": () =>
      Response.json({
        data: {
          stages: [{ id: "lead_in", label: "Lead masuk" }],
          sectors: [],
          sources: [],
          pics: [],
        },
      }),
  };
  const mixed = (view: "full" | "limited", member: object) =>
    rows(view, [
      { member, client: { ...client, id: "k2", code: "CIC-C-0002" }, hasSamePhone: false },
      { member: null, client, hasSamePhone: true },
    ]);

  it("klien tanpa akun tampil di daftar yang sama, bertautan ke rinciannya, tanpa tindakan akun", async () => {
    open([...MANAGER, "clients.read"], {
      ...STAGES,
      [`POST ${SEARCH}`]: () => mixed("full", full),
    });
    const row = (await screen.findByText("Citra Contoh")).closest("tr") as HTMLElement;
    for (const text of ["Katering Citra", "Lead masuk", "Belum punya akun", "+6281200000009"])
      expect(within(row).getByText(text)).toBeTruthy();
    expect(within(row).getByText("Nomor WA sama dengan data lain")).toBeTruthy();
    expect(within(row).getByRole("link", { name: "CIC-C-0001" }).getAttribute("href")).toBe(
      "/app/klien/k1",
    );
    expect(within(row).queryByRole("button")).toBeNull();
    const own = screen.getByText(full.name).closest("tr") as HTMLElement;
    expect(within(own).getByRole("link", { name: "CIC-C-0002" })).toBeTruthy();
    expect(within(own).getByRole("button", { name: `Nonaktifkan ${full.name}` })).toBeTruthy();
  });

  it("menyaring menurut jenis, tahap, dan arsip", async () => {
    const user = userEvent.setup();
    open([...MANAGER, "clients.read"], {
      ...STAGES,
      [`POST ${SEARCH}`]: () => mixed("full", full),
    });
    await screen.findByText("Citra Contoh");
    await user.selectOptions(screen.getByRole("combobox", { name: "Tampilkan" }), "client");
    await screen.findByRole("option", { name: "Lead masuk" });
    await user.selectOptions(screen.getByRole("combobox", { name: "Tahap klien" }), "lead_in");
    await user.selectOptions(screen.getByRole("combobox", { name: "Arsip" }), "archived");
    await waitFor(() =>
      expect(lastSearch()).toMatchObject({ kind: "client", stage: "lead_in", archive: "archived" }),
    );
  });

  it("Marketing melihat klien di daftar yang sama, tanpa kolom khusus Tim Pusat", async () => {
    open([...MARKETING, "clients.read"], {
      ...STAGES,
      [`POST ${SEARCH}`]: () => mixed("limited", base),
    });
    const table = await screen.findByRole("table", { name: "Daftar member" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual(["Nama", "Klien", "Status", "WA", "Usaha", "Jenis bisnis", "Kota", "Provinsi"]);
    expect(within(table).getByText("Citra Contoh")).toBeTruthy();
  });

  it("tanpa izin klien: saringan di alamat diabaikan dan pilihannya tidak ada", async () => {
    open(
      MANAGER,
      { [`POST ${SEARCH}`]: () => page("full", [full]) },
      "/app/member?kind=client&stage=lead_in&archive=archived",
    );
    await screen.findByText(full.name);
    expect(lastSearch()).toMatchObject({ kind: "all", stage: "", archive: "active" });
    for (const name of ["Tampilkan", "Tahap klien", "Arsip"])
      expect(screen.queryByRole("combobox", { name })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Klien" })).toBeNull();
  });
});

it("akun berganti: jawaban terlambat milik akun lama tidak tampil atau tersimpan", async () => {
  const late = Promise.withResolvers<Response>();
  let asked = 0;
  const client = open(MANAGER, {
    [`POST ${SEARCH}`]: () => (asked++ === 0 ? late.promise : page("limited", [base])),
  });
  await waitFor(() => expect(calls(SEARCH)).toHaveLength(1));
  await act(async () => client.setQueryData(["me"], { data: meData("u2", "Budi", MARKETING) }));
  await act(async () => late.resolve(page("full", [full])));
  await screen.findByText(base.name);
  expect(document.body.textContent).not.toContain(full.email);
  expect(cached(client)).not.toContain(full.email);
});

it("server menyatakan akunnya berganti: konfirmasi dan data lama dibuang", async () => {
  let me = meData("u1", "Alya", MANAGER);
  const client = open(MANAGER, {
    "GET /api/v1/me": () => Response.json({ data: me }),
    [`POST ${SEARCH}`]: () =>
      me.id === "u1" ? page("full", [full]) : page("limited", [{ ...base, name: "Lain" }]),
    "POST /api/v1/members/m1/disable": () => {
      me = meData("u2", "Budi", MARKETING);
      return denied(409, "ACTOR_MISMATCH", "Berganti.");
    },
  });
  await userEvent.click(await screen.findByRole("button", { name: `Nonaktifkan ${full.name}` }));
  await userEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", { name: "Nonaktifkan" }),
  );
  expect(await screen.findByText("Lain")).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.body.textContent).not.toContain(full.email);
  expect(cached(client)).not.toContain(full.email);
});

it("tanpa izin: menu tidak tampil dan halamannya ditolak", async () => {
  open(["projects.read:assigned"], {});
  expect(await screen.findByText("Tidak punya akses")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Member" })).toBeNull();
  expect(calls(SEARCH)).toHaveLength(0);
});
