import { EXPECTED_ACTOR_HEADER } from "@cic/contracts";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { denied, openApp, signedIn } from "../../test/render-app";
import { createQueryClient } from "./query-client";

const page = { page: 1, pageSize: 25, total: 0 };
const READS = {
  "GET /api/v1/consultants": () => Response.json({ data: [], meta: page }),
  "GET /api/v1/consultants/filter-options": () =>
    Response.json({ data: { classOrigins: [], expertise: [] } }),
  "GET /api/v1/admin/options": () => Response.json({ data: [], meta: page }),
  "GET /api/v1/admin/users": () => Response.json({ data: [], meta: page }),
  "GET /api/v1/regions/provinces": () => Response.json({ data: [] }),
  "GET /api/v1/members/filter-options": () => Response.json({ data: { sectors: [] } }),
  "POST /api/v1/member-directory/search": () =>
    Response.json({ view: "full", data: [], meta: page }),
};
const CLIENT_HEADER =
  "nama_usaha,nama_pemilik,wa_pemilik,jabatan_pemilik,kode_bidang_usaha,kode_kepemilikan,kode_bentuk_usaha,kode_lama_usaha,kode_kota,jumlah_karyawan,jumlah_cabang,kode_sumber,tahap_asal,wa_sama_disetujui";

const kinds = [
  {
    name: "Klien",
    path: "/app/klien",
    url: "/api/v1/clients/import",
    item: "klien",
    manage: ["clients.read", "clients.identity.read", "clients.manage", "clients.export"],
    csv: `${CLIENT_HEADER}\r\nUsaha rahasia,Pemilik,+6281200000001,,Kuliner,,,,32.01,5,,,Lead masuk,ya`,
    row: {
      businessName: "Usaha rahasia",
      ownerName: "Pemilik",
      ownerPhoneE164: "+6281200000001",
      ownerPosition: null,
      sectorCode: "kuliner",
      ownershipCode: null,
      legalFormCode: null,
      businessAgeCode: null,
      cityCode: "3201",
      employeeCount: 5,
      branchCount: null,
      sourceCode: null,
      originStage: "lead_in",
      allowSamePhone: true,
    },
  },
  {
    name: "Kategori & Pilihan",
    path: "/app/kategori",
    url: "/api/v1/admin/options/import",
    item: "pilihan",
    manage: ["master-data.manage"],
    csv: "kelompok,nama_pilihan\r\nexpertise,Pilihan rahasia",
    row: { set: "expertise", label: "Pilihan rahasia" },
  },
  {
    name: "Member",
    path: "/app/member",
    url: "/api/v1/members/import",
    item: "Member",
    manage: ["members.read", "members.contact.read", "members.manage"],
    csv: "nama_lengkap,email\r\nOrang,rahasia@contoh.test",
    row: { name: "Orang", email: "rahasia@contoh.test" },
  },
  {
    name: "Pengguna",
    path: "/app/pengguna",
    url: "/api/v1/admin/users/import",
    item: "pengguna",
    manage: ["users.manage"],
    csv: "nama_lengkap,email,peran\r\nOrang,rahasia@contoh.test,QA;Marketing",
    row: { name: "Orang", email: "rahasia@contoh.test", roles: ["qa", "marketing"] },
  },
];
type Kind = (typeof kinds)[number];
type Sent = { dryRun: boolean; rows: unknown[] };

const calls = (url: string) => vi.mocked(fetch).mock.calls.filter(([target]) => target === url);
const sent = (url: string) => calls(url).map(([, init]) => JSON.parse(String(init?.body)) as Sent);
const results = (status: string, code: string | null = null, issues: object[] = []) =>
  Response.json({ data: [{ status, code, issues }] });

function open(
  kind: Kind,
  reply: (request: Sent) => Response = ({ dryRun }) =>
    results(dryRun ? "ready" : "imported", "K-1"),
  environment = "development",
  grants = kind.manage,
) {
  const client = createQueryClient();
  openApp(
    kind.path,
    {
      ...READS,
      ...signedIn(...grants),
      "GET /api/v1/health": () =>
        Response.json({
          data: { status: "ok", environment, version: "test", checks: { database: "ok" } },
        }),
      [`POST ${kind.url}`]: () => reply(sent(kind.url).at(-1) as Sent),
    },
    client,
  );
  return client;
}
async function upload(kind: Kind) {
  await userEvent.click(await screen.findByRole("button", { name: "Impor CSV" }));
  fireEvent.change(screen.getByLabelText("Berkas CSV"), {
    target: { files: [new File([kind.csv], "contoh.csv", { type: "text/csv" })] },
  });
}

describe.each(kinds)("impor $name", (kind) => {
  it("memeriksa dulu, menyimpan setelah disetujui, dan tidak meninggalkan isi berkas", async () => {
    const client = open(kind);
    await upload(kind);
    const confirm = await screen.findByRole("button", { name: `Impor 1 ${kind.item}` });
    expect(sent(kind.url)).toEqual([{ dryRun: true, rows: [kind.row] }]);
    await userEvent.click(confirm);
    await userEvent.click(await screen.findByText("Laporan hasil impor"));
    expect(screen.getByText("Baris 2: K-1")).toBeTruthy();
    expect(sent(kind.url)).toEqual([
      { dryRun: true, rows: [kind.row] },
      { dryRun: false, rows: [kind.row] },
    ]);
    for (const [, init] of calls(kind.url))
      expect(new Headers(init?.headers).get(EXPECTED_ACTOR_HEADER)).toBe("u1");
    expect(document.body.innerHTML).not.toContain("rahasia");
    for (const { state } of client.getMutationCache().getAll()) {
      expect((state.variables as { take?: () => unknown[] }).take?.() ?? []).toEqual([]);
      expect(JSON.stringify(state)).not.toContain("rahasia");
    }
  });

  it("akun berganti: dialog dibuang dan tidak ada yang dikirim ulang", async () => {
    open(kind, () => denied(409, "ACTOR_MISMATCH", "Akun yang masuk sudah berganti."));
    await upload(kind);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls(kind.url)).toHaveLength(1);
  });
});

/**
 * Izin yang diperiksa server sebelum mengimpor. Semuanya harus bercakupan `all`. Yang pertama juga
 * membuka layarnya; tanpa itu layarnya sendiri ditolak.
 */
const REQUIRED = [
  ["/app/klien", ["clients.read", "clients.identity.read", "clients.manage", "clients.export"]],
  ["/app/konsultan", ["consultants.read", "consultants.manage", "consultants.private.read"]],
  ["/app/kategori", ["master-data.manage"]],
  ["/app/pengguna", ["users.manage"]],
  ["/app/member", ["members.read", "members.manage"]],
] as const;

async function importButton(
  path: string,
  grants: readonly string[],
  { environment = "development", opensScreen = true } = {},
) {
  open({ ...(kinds[0] as Kind), path }, undefined, environment, [...grants]);
  await screen.findAllByRole("heading", { level: 1 });
  // Layar yang terbuka selalu membaca gerbangnya dulu, supaya tombol yang belum sempat tampil tidak
  // dikira tidak ada.
  if (opensScreen) await waitFor(() => expect(calls("/api/v1/health").length).toBeGreaterThan(0));
  await new Promise((resolve) => setTimeout(resolve, 20));
  return screen.queryByRole("button", { name: "Impor CSV" });
}

describe.each(REQUIRED)("tombol impor di %s mengikuti izin server", (path, required) => {
  it.each(["development", "production"])(
    "tampil di %s bila semua izinnya ada",
    async (environment) => {
      expect(await importButton(path, required, { environment })).toBeTruthy();
    },
  );

  it("tidak tampil bila lingkungannya tidak dikenal", async () => {
    expect(await importButton(path, required, { environment: "staging" })).toBeNull();
  });

  it.each(required)("tidak tampil tanpa %s", async (missing) => {
    // Izin lain membuat layarnya tetap bisa dibuka, supaya yang diuji memang tombolnya.
    const rest = required.filter((permission) => permission !== missing);
    const opensScreen = missing !== required[0];
    expect(await importButton(path, ["audit-logs.read", ...rest], { opensScreen })).toBeNull();
  });

  it.each(required)("tidak tampil bila %s hanya bercakupan own", async (narrow) => {
    const grants = required.map((permission) =>
      permission === narrow ? `${permission}:own` : permission,
    );
    const opensScreen = narrow !== required[0];
    expect(await importButton(path, ["audit-logs.read", ...grants], { opensScreen })).toBeNull();
  });
});

it.each(["development", "production"])(
  "%s membuka impor konsultan, dan ekspornya tetap tertutup bagi yang berhak",
  async (environment) => {
    const grants = [
      "consultants.read",
      "consultants.manage",
      "consultants.private.read",
      "consultants.export",
    ];
    expect(await importButton("/app/konsultan", grants, { environment })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ekspor CSV" })).toBeNull();
  },
);

/** Izin klien setiap peran, dari 0007_clients.sql dan 0008_client_notes_permissions.sql. */
it.each([
  [
    "Marketing",
    [
      "read",
      "manage",
      "identity.read",
      "staffing.read",
      "crm.manage",
      "notes.read",
      "notes.manage",
    ],
  ],
  ["Manajemen", ["read", "identity.read", "staffing.read", "operations.read", "export"]],
  ["QA", ["read", "staffing.read", "operations.read"]],
])("%s membuka daftar klien tanpa tombol impor", async (_role, permissions) => {
  const grants = permissions.map((permission) => `clients.${permission}`);
  expect(await importButton("/app/klien", grants)).toBeNull();
  expect(screen.getByRole("heading", { level: 1, name: "Data Klien" })).toBeTruthy();
});

it("klien: kemungkinan duplikat dari server tampil dengan klien pembandingnya", async () => {
  const [kind] = kinds as [Kind];
  const message = "Kemungkinan duplikat dari CIC-C-0007. Dilewati; data yang ada tidak diubah.";
  open(kind, () => results("exists", "CIC-C-0007", [{ field: "ownerPhoneE164", message }]));
  await upload(kind);
  const review = await screen.findByRole("region", { name: "Baris yang dilewati dan perlu dicek" });
  expect(within(review).getByRole("listitem").textContent).toBe(
    `Baris 2 · data pembanding CIC-C-0007wa_pemilik: ${message}`,
  );
  expect(screen.queryByRole("button", { name: /^Impor \d/ })).toBeNull();
});
