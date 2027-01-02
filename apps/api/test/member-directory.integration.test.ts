import { env } from "cloudflare:workers";
import {
  type MemberDirectoryPage,
  type MemberDirectoryRow,
  memberDirectoryPageSchema,
} from "@cic/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { directoryStatements } from "../src/modules/clients/infrastructure/d1-member-directory-reader";
import { customRole, prepareClients, type Role, request } from "./client-api";
import { addClient, sql } from "./client-fixtures";

/** Klien tidak bisa dihapus, jadi setiap test mencari dengan katanya sendiri. */
let tag = "";
let sequence = 0;
const phoneOf = () =>
  `+62877${String(Date.now() % 1e6).padStart(6, "0")}${String(sequence).padStart(3, "0")}`;

async function addMember(name: string, changes: Record<string, unknown> = {}) {
  sequence += 1;
  const id = `anggota-${tag}-${sequence}`;
  const { at = 1, status = "active", phone = phoneOf(), city = "3201", sector = null } = changes;
  await env.DB.batch([
    sql(
      `INSERT INTO users (id, realm, email, email_normalized, full_name, phone_e164, status, created_at, updated_at)
       VALUES (?1, 'member', ?2, ?2, ?3, ?4, ?5, 1, 1)`,
      `akun-${id}`,
      `${id}@rahasia.test`,
      `${name} ${tag}`,
      phone,
      status,
    ),
    sql(
      `INSERT INTO members (id, user_id, list_key, city_code, business_name, business_sector_option_id,
         business_address, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'Usaha member', ?, 'Jalan Rahasia', ?, 1)`,
      id,
      `akun-${id}`,
      crypto.randomUUID().replaceAll("-", ""),
      city,
      sector,
      at,
    ),
  ]);
  return { id, phone: phone as string };
}
const addBusiness = (owner: string, columns: Record<string, unknown> = {}) => {
  sequence += 1;
  return addClient({
    id: `usaha-${tag}-${sequence}`,
    code: `CIC-C-${9_000_000 + Number.parseInt(tag, 36)}${sequence}`,
    business_name: `Toko ${owner} ${tag}`,
    owner_name: `${owner} ${tag}`,
    owner_phone_e164: phoneOf(),
    created_by: "super-admin",
    ...columns,
  });
};

const search = (role: Role | null, body: object = {}) =>
  request(role, "POST", "/member-directory/search", { q: tag, ...body });
const found = async (role: Role, body: object = {}): Promise<MemberDirectoryPage> => {
  const response = await search(role, body);
  expect(response.status, await response.clone().text()).toBe(200);
  return memberDirectoryPageSchema.parse(await response.json());
};
/** Nama depan saja, tanpa kata pencariannya. */
const nameOf = ({ member, client }: MemberDirectoryRow) =>
  (member?.name ?? client?.ownerName ?? client?.businessName ?? "").replace(` ${tag}`, "");
const namesOf = async (role: Role, body: object = {}) => (await found(role, body)).data.map(nameOf);

beforeEach(async () => {
  await prepareClients();
  tag = Math.random().toString(36).slice(2, 6).padEnd(4, "x");
  sequence = 0;
});

/** Tiga keadaan: member saja, member dan klien, klien tanpa akun. */
async function addThree() {
  const only = await addMember("Ani", { at: 3 });
  const both = await addMember("Budi", { at: 2 });
  const linked = await addBusiness("Budi", { member_id: both.id });
  const alone = await addBusiness("Citra", { created_at: 9 });
  return { only, both, linked, alone };
}

describe("isi daftar", () => {
  it("setiap orang tampil sekali, dengan akun dan data kliennya", async () => {
    const { only, both, linked, alone } = await addThree();
    const { view, data, meta } = await found("operations");
    expect([view, meta.total, data.map(nameOf)]).toEqual(["full", 3, ["Ani", "Budi", "Citra"]]);
    const [ani, budi, citra] = data;
    expect(ani).toMatchObject({ member: { id: only.id }, client: null, hasSamePhone: false });
    expect(budi).toMatchObject({
      member: { id: both.id, email: expect.any(String) },
      client: { id: linked, stage: { key: "lead_in" }, archivedAt: null },
    });
    expect(citra).toMatchObject({ member: null, client: { id: alone } });
  });

  it.each([
    ["member", ["Ani"]],
    ["member_client", ["Budi"]],
    ["client", ["Citra"]],
  ])("saringan jenis %s", async (kind, names) => {
    await addThree();
    expect(await namesOf("operations", { kind })).toEqual(names);
  });

  it("halaman mengikuti seluruh gabungan, tanpa baris ganda atau terlewat", async () => {
    await addThree();
    const more = ["F01", "F02", "F03", "F04", "F05", "F06", "F07", "F08", "F09"];
    for (const [at, name] of more.entries())
      await (at % 2 === 0 ? addMember(name, { at: 0 }) : addBusiness(name, { created_at: 0 }));
    const pages = await Promise.all(
      [1, 2, 3].map((page) => found("operations", { page, pageSize: 10 })),
    );
    expect(pages.map(({ data }) => data.length)).toEqual([10, 2, 0]);
    expect(pages.flatMap(({ data }) => data.map(nameOf))).toEqual([
      "Ani",
      "Budi",
      "Citra",
      ...more,
    ]);
    for (const { meta } of pages) expect(meta.total).toBe(12);
    expect((await namesOf("operations", { sort: "createdAt:desc" })).slice(0, 3)).toEqual([
      "Citra",
      "Ani",
      "Budi",
    ]);
  });

  it("status akun, tahap, provinsi, dan bidang", async () => {
    await addThree();
    await addMember("Dewi", { status: "disabled", city: null, sector: "bidang" });
    await addBusiness("Eka", { city_code: "3201", sector_option_id: "bidang" });
    expect(await namesOf("operations", { status: "disabled" })).toEqual(["Dewi"]);
    expect(await namesOf("operations", { status: "active" })).toEqual(["Ani", "Budi"]);
    expect(await namesOf("operations", { stage: "lead_in" })).toEqual(["Budi", "Citra", "Eka"]);
    expect(await namesOf("operations", { stage: "agreement" })).toEqual([]);
    expect(await namesOf("operations", { province: "32" })).toEqual(["Ani", "Budi", "Eka"]);
    expect(await namesOf("operations", { sector: "bidang" })).toEqual(["Dewi", "Eka"]);
  });

  it("klien tanpa akun yang terarsip hanya tampil lewat saringan Arsip; akunnya selalu tampil", async () => {
    const { linked, alone } = await addThree();
    await sql(
      "UPDATE clients SET archived_at = 5, version = version + 1 WHERE id IN (?, ?)",
      linked,
      alone,
    ).run();
    expect(await namesOf("operations")).toEqual(["Ani", "Budi"]);
    expect(await namesOf("operations", { archive: "archived" })).toEqual(["Budi", "Citra"]);
  });

  it("nomor WA yang sama hanya ditandai di kedua sisi, tidak digabung", async () => {
    const { only, both } = await addThree();
    await addBusiness("Ani usaha", { owner_phone_e164: only.phone });
    await addBusiness("Budi usaha", { owner_phone_e164: both.phone });
    const { data } = await found("operations");
    expect(data.filter(({ hasSamePhone }) => hasSamePhone).map(nameOf)).toEqual([
      "Ani",
      "Ani usaha",
      "Budi",
      "Budi usaha",
    ]);
    expect(data).toHaveLength(5);
  });

  it("dicari lewat nama usaha, kode, pemilik, dan nomor", async () => {
    const { linked } = await addThree();
    const { code, phone } = (await sql(
      "SELECT code, owner_phone_e164 AS phone FROM clients WHERE id = ?",
      linked,
    ).first()) as { code: string; phone: string };
    for (const q of [`Toko Budi ${tag}`, code, phone, `0${phone.slice(3)}`])
      expect(await namesOf("operations", { q })).toEqual(["Budi"]);
  });
});

describe("hak akses", () => {
  it("tanpa login 401; QA dan Konsultan 403", async () => {
    expect((await search(null)).status).toBe(401);
    for (const role of ["qa", "consultant"] as const) expect((await search(role)).status).toBe(403);
  });

  it("Super Admin, Manajemen, dan Operasional melihat daftar yang sama", async () => {
    await addThree();
    const expected = await found("operations");
    for (const role of ["super-admin", "management"] as const)
      expect(await found(role)).toEqual(expected);
  });

  it("Marketing melihat klien, tetapi tidak email, pengenal, alamat, atau waktu daftar member", async () => {
    const { only } = await addThree();
    const page = await found("marketing");
    expect([page.view, page.data.map(nameOf)]).toEqual(["limited", ["Ani", "Budi", "Citra"]]);
    expect(JSON.stringify(page)).not.toMatch(/rahasia|anggota-|registeredOn/i);
    expect((await search("marketing", { sort: "createdAt:desc" })).status).toBe(403);
    // Mencari dengan email tidak boleh membuktikan keberadaannya.
    expect(await namesOf("marketing", { q: `${only.id}@rahasia.test` })).toEqual([]);
  });

  it("tanpa hak klien: hanya akun member, tanpa tanda apa pun tentang kliennya", async () => {
    const { linked } = await addThree();
    const role = await customRole({ "members.read": "all", "members.contact.read": "all" });
    const { data, meta } = await found(role);
    expect([data.map(nameOf), meta.total]).toEqual([["Ani", "Budi"], 2]);
    for (const { client, hasSamePhone } of data)
      expect([client, hasSamePhone]).toEqual([null, false]);
    for (const body of [{ kind: "member" }, { stage: "lead_in" }, { archive: "archived" }])
      expect((await search(role, body)).status).toBe(403);
    expect(await namesOf(role, { q: `Toko Budi ${tag}` })).toEqual([]);
    expect(JSON.stringify(data)).not.toContain(linked);
  });

  it("tanpa hak identitas klien: pemilik dan nomornya tidak dikirim, tidak dicari, tidak menandai", async () => {
    const { only } = await addThree();
    await addBusiness("Ani usaha", { owner_phone_e164: only.phone });
    const role = await customRole({
      "members.read": "all",
      "members.contact.read": "all",
      "clients.read": "all",
    });
    const { data } = await found(role, { kind: "client" });
    expect(data).toHaveLength(2);
    for (const { client, hasSamePhone } of data) {
      expect(hasSamePhone).toBe(false);
      expect(Object.keys(client ?? {})).not.toContain("ownerName");
      expect(Object.keys(client ?? {})).not.toContain("ownerPhoneE164");
    }
    expect(await namesOf(role, { q: only.phone })).toEqual(["Ani"]);
  });

  it("kuerinya tidak menyentuh kolom di luar hak", () => {
    const base = {
      q: "0812345678",
      page: 1,
      pageSize: 25,
      status: "all",
      province: "",
      sector: "",
      sort: "name:asc",
      kind: "all",
      stage: "",
      archive: "active",
    } as const;
    const text = (scope: Parameters<typeof directoryStatements>[1]) =>
      JSON.stringify(directoryStatements(base, scope));
    const limited = text({ seesContact: false, seesClients: false, seesOwner: false });
    expect(limited).not.toMatch(/u\.email|district_name|business_address|clients/);
    const withoutOwner = text({ seesContact: false, seesClients: true, seesOwner: false });
    expect(withoutOwner).not.toMatch(/owner_/);
    expect(withoutOwner).toMatch(/LEFT JOIN clients/);
  });

  it.each([{ kind: "lain" }, { sort: "email:asc" }, { pageSize: 500 }, { email: "x" }])(
    "menolak isian %o",
    async (body) => {
      expect((await search("operations", body)).status).toBe(400);
    },
  );
});
