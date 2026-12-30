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
const page = (view: "full" | "limited", data: object[]) =>
  Response.json({ view, data, meta: { page: 1, pageSize: 25, total: data.length } });
const SEARCH = "/api/v1/members/search";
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
    expect(screen.queryByRole("button", { name: "Pengaturan pendaftaran" })).toBeNull();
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
    open([...MANAGER, "registration.manage"], {
      [`POST ${SEARCH}`]: () => page("full", []),
      [`GET ${path}`]: () =>
        Response.json({
          data: { isOpen: false, consentVersion: null, version: 1, allowedConsentVersions: [] },
        }),
    });
    await userEvent.click(await screen.findByRole("button", { name: "Pengaturan pendaftaran" }));
    const dialog = within(await screen.findByRole("dialog"));
    const button = await dialog.findByRole("button", { name: "Buka pendaftaran" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(calls(path)).toHaveLength(1);
    expect(new Headers(calls(path)[0]?.[1]?.headers).get(EXPECTED_ACTOR_HEADER)).toBe("u1");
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
