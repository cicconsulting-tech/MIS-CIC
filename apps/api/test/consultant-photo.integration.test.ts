import { env } from "cloudflare:workers";
import {
  consultantPageSchema,
  EXPECTED_ACTOR_HEADER,
  errorResponseSchema,
  ownConsultantResponseSchema,
  photoUploadResponseSchema,
} from "@cic/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { type Actor, mergePermissions } from "../src/kernel/actor";
import { SETTLED_MS, UPLOADS_PER_HOUR } from "../src/modules/consultants/application/photo";
import { signParams } from "../src/platform/media/cloudinary";
import { addUser, clearIdentity } from "./fixtures";

const SECRET = "rahasia-uji";
const READY = {
  CLOUDINARY_CLOUD_NAME: "awan-uji",
  CLOUDINARY_API_KEY: "123",
  CLOUDINARY_API_SECRET: SECRET,
};
const PROFILE = "/api/v1/me/consultant-profile";
const PHOTO = `${PROFILE}/photo`;
const BASE = "https://res.cloudinary.com/awan-uji/image/authenticated/";

const actor = (userId: string, scope: "own" | "all" | null = "own"): Actor => ({
  userId,
  name: userId,
  permissions: mergePermissions(
    scope
      ? [
          ["consultants.read", scope],
          ["consultants.manage", scope],
        ]
      : [["clients.read", "all"]],
  ),
});
const ana = actor("ana");
const budi = actor("budi");

/** Cloudinary palsu: isinya hanya berubah lewat unggahan dan penghapusan yang sah. */
const stored = new Map<string, Record<string, unknown>>();
let isDown = false;
const cloudinary = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = new URL(String(input));
  expect(url.origin).toBe("https://api.cloudinary.com");
  if (isDown) return new Response("", { status: 500 });
  const id = url.pathname.split("/resources/image/authenticated/")[1];
  if (id) {
    const asset = stored.get(id);
    return asset ? Response.json(asset) : Response.json({}, { status: 404 });
  }
  const { signature, api_key, ...fields } = Object.fromEntries(init?.body as URLSearchParams);
  expect(signature).toBe(await signParams(fields, SECRET));
  const result = stored.delete(fields.public_id ?? "") ? "ok" : "not found";
  return Response.json({ result });
};

const send = (who: Actor | null, method: string, path: string, body?: unknown, settings = READY) =>
  createApp({ resolveActor: async () => who }).request(
    path,
    {
      method,
      headers: {
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "same-origin",
        [EXPECTED_ACTOR_HEADER]: who?.userId ?? "x",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
    { ...env, ...settings } as Env,
  );
const codeOf = async (response: Response) =>
  errorResponseSchema.parse(await response.json()).error.code;
const start = async (who = ana) => {
  const response = await send(who, "POST", `${PHOTO}/uploads`);
  expect(response.status).toBe(201);
  return photoUploadResponseSchema.parse(await response.json()).data;
};
/** Yang dilakukan browser: mengirim berkasnya memakai izin itu. */
const upload = async (who = ana, change: Record<string, unknown> = {}) => {
  const { uploadId, fields } = await start(who);
  const publicId = fields.public_id ?? "";
  stored.set(publicId, {
    asset_id: `aset-${uploadId}`,
    public_id: publicId,
    format: "jpg",
    resource_type: "image",
    type: "authenticated",
    width: 320,
    height: 320,
    bytes: 20_000,
    ...change,
  });
  return { uploadId, publicId };
};
const confirm = (uploadId: string, who = ana) => send(who, "PUT", PHOTO, { uploadId });
const own = async (who = ana, settings = READY) =>
  ownConsultantResponseSchema.parse(
    await (await send(who, "GET", PROFILE, undefined, settings)).json(),
  ).data;
const rows = async () =>
  (await env.DB.prepare("SELECT id, status FROM consultant_photos ORDER BY created_at, id").all())
    .results;
const audits = async () =>
  (
    await env.DB.prepare(
      "SELECT action, entity_id, metadata_json FROM audit_logs WHERE id > ? AND action LIKE 'consultant.photo%' ORDER BY id",
    )
      .bind(auditStart)
      .all()
  ).results;

let auditStart = 0;
beforeEach(async () => {
  stored.clear();
  isDown = false;
  vi.stubGlobal("fetch", vi.fn(cloudinary));
  await env.DB.exec("DELETE FROM consultant_photos");
  await clearIdentity();
  await env.DB.exec("DELETE FROM master_options");
  for (const id of ["ana", "budi", "tanpa-profil"])
    await addUser({ id, roles: ["role-consultant"] });
  await env.DB.batch([
    ...[
      ["o", "class_origin"],
      ["b", "batch"],
      ["e", "expertise"],
    ].map(([id, set]) =>
      env.DB.prepare(
        "INSERT INTO master_options (id, set_key, code, label, created_at, updated_at) VALUES (?1, ?2, ?1, ?1, 0, 0)",
      ).bind(id, set),
    ),
    ...["ana", "budi"].flatMap((user, index) => [
      env.DB.prepare(
        `INSERT INTO consultants (id, code, user_id, nickname, gender, city_code,
           class_origin_option_id, cohort_option_id, joined_on, availability_confirmed_at,
           created_at, updated_at)
         VALUES (?, ?, ?, ?, 'female', '3201', 'o', 'b', '2026-01-01', 5, 0, 0)`,
      ).bind(`c-${user}`, `CIC-K-000${index + 1}`, user, user),
      env.DB.prepare("INSERT INTO consultant_options VALUES (?, 'e')").bind(`c-${user}`),
      env.DB.prepare("INSERT INTO consultant_service_areas VALUES (?, '32')").bind(`c-${user}`),
    ]),
  ]);
  auditStart =
    (await env.DB.prepare("SELECT COALESCE(MAX(id), 0) AS id FROM audit_logs").first<number>(
      "id",
    )) ?? 0;
});
afterEach(() => vi.useRealTimers());

describe("mengganti foto", () => {
  it("tampil di profil sendiri dan di data konsultan, dan tercatat tanpa nama berkasnya", async () => {
    expect(await own()).toMatchObject({ canChangePhoto: true });
    expect(await own()).not.toHaveProperty("photoUrl");
    const { uploadId, publicId } = await upload();
    expect(publicId).toBe(`mis-cic/local/consultants/${uploadId}`);
    expect((await confirm(uploadId)).status).toBe(200);

    const url = (await own())?.photoUrl;
    expect(url).toMatch(new RegExp(`^${BASE}s--[\\w-]{8}--/${publicId}\\.jpg$`));
    const reader = actor("budi", "all");
    const list = consultantPageSchema.parse(
      await (await send(reader, "GET", "/api/v1/consultants")).json(),
    ).data;
    expect(list.map(({ id, photoUrl }) => [id, photoUrl])).toEqual([
      ["c-ana", url],
      ["c-budi", undefined],
    ]);
    const detail = await (await send(reader, "GET", "/api/v1/consultants/c-ana")).json();
    expect(detail).toMatchObject({ data: { photoUrl: url } });
    expect(await audits()).toEqual([
      { action: "consultant.photo-updated", entity_id: "c-ana", metadata_json: null },
    ]);
  });

  it("D1 hanya menyimpan penunjuk, tanpa tanda tangan atau isi gambar", async () => {
    const { uploadId, publicId } = await upload();
    await confirm(uploadId);
    const row = await env.DB.prepare("SELECT * FROM consultant_photos").first();
    expect(row).toMatchObject({
      consultant_id: "c-ana",
      status: "active",
      public_id: publicId,
      asset_id: `aset-${uploadId}`,
      base_url: BASE.slice(0, -1),
      width: 320,
      height: 320,
      bytes: 20_000,
    });
    expect(JSON.stringify(row)).not.toMatch(/s--|signature|rahasia/);
  });

  it("foto lama langsung dihapus dari penyimpanan", async () => {
    const first = await upload();
    await confirm(first.uploadId);
    const second = await upload();
    await confirm(second.uploadId);
    expect([...stored.keys()]).toEqual([second.publicId]);
    expect((await own())?.photoUrl).toContain(second.uploadId);
  });

  it("konfirmasi ulang yang sama aman, dan yang bersamaan menyisakan satu foto", async () => {
    const first = await upload();
    await confirm(first.uploadId);
    expect((await confirm(first.uploadId)).status).toBe(200);
    expect(await audits()).toHaveLength(1);

    const pair = [await upload(), await upload()];
    await Promise.all(pair.map(({ uploadId }) => confirm(uploadId)));
    const active = (await rows()).filter(({ status }) => status === "active");
    expect(active).toHaveLength(1);
    expect([...stored.keys()]).toEqual([`mis-cic/local/consultants/${active[0]?.id}`]);
  });

  it.each([
    ["ukuran piksel lain", { width: 4000 }],
    ["format lain", { format: "gif" }],
    ["terlalu besar", { bytes: 5_000_000 }],
  ])("menolak dan menghapus berkas dengan %s", async (_name, change) => {
    const { uploadId } = await upload(ana, change);
    const response = await confirm(uploadId);
    expect(response.status).toBe(422);
    expect(stored.size).toBe(0);
    expect(await own()).not.toHaveProperty("photoUrl");
    expect((await confirm(uploadId)).status).toBe(422);
  });

  it("berkas yang belum sampai ditolak, lalu bisa dikonfirmasi sesudah sampai", async () => {
    const { uploadId, publicId } = await upload();
    const asset = stored.get(publicId) ?? {};
    stored.delete(publicId);
    expect((await confirm(uploadId)).status).toBe(422);
    stored.set(publicId, asset);
    expect((await confirm(uploadId)).status).toBe(200);
  });

  it("penyimpanan terganggu: 502, foto lama tetap, dan bisa diulang", async () => {
    const first = await upload();
    await confirm(first.uploadId);
    const second = await upload();
    isDown = true;
    const response = await confirm(second.uploadId);
    expect(response.status).toBe(502);
    expect(await codeOf(response)).toBe("EXTERNAL_SERVICE");
    expect((await own())?.photoUrl).toContain(first.uploadId);
    isDown = false;
    expect((await confirm(second.uploadId)).status).toBe(200);
  });
});

describe("menghapus foto", () => {
  it("kembali ke inisial dan berkasnya ikut hilang", async () => {
    const { uploadId } = await upload();
    await confirm(uploadId);
    expect((await send(ana, "DELETE", PHOTO)).status).toBe(204);
    expect(await own()).not.toHaveProperty("photoUrl");
    expect(stored.size).toBe(0);
    expect((await send(ana, "DELETE", PHOTO)).status).toBe(404);
    expect((await audits()).map(({ action }) => action)).toEqual([
      "consultant.photo-updated",
      "consultant.photo-removed",
    ]);
  });

  it("tetap berhasil saat penyimpanan terganggu; berkasnya dihapus pada perubahan berikutnya", async () => {
    const { uploadId, publicId } = await upload();
    await confirm(uploadId);
    isDown = true;
    expect((await send(ana, "DELETE", PHOTO)).status).toBe(204);
    expect(await own()).not.toHaveProperty("photoUrl");
    expect(stored.has(publicId)).toBe(true);
    isDown = false;
    await confirm((await upload(budi)).uploadId, budi);
    expect(stored.has(publicId)).toBe(false);
  });
});

describe("berkas yatim", () => {
  it("unggahan yang tidak selesai dihapus sesudah izinnya berakhir, lalu barisnya dilupakan", async () => {
    vi.useFakeTimers({ now: 1_800_000_000_000, toFake: ["Date"] });
    const abandoned = await upload();
    await confirm((await upload(budi)).uploadId, budi);
    // Izinnya masih berlaku: belum boleh disentuh.
    expect(stored.has(abandoned.publicId)).toBe(true);

    vi.setSystemTime(Date.now() + SETTLED_MS + 1);
    await confirm((await upload(budi)).uploadId, budi);
    expect(stored.has(abandoned.publicId)).toBe(false);
    expect((await rows()).map(({ id }) => id)).not.toContain(abandoned.uploadId);
  });

  it("foto yang diganti diingat sampai izin unggahnya berakhir, karena namanya masih bisa terisi", async () => {
    vi.useFakeTimers({ now: 1_800_000_000_000, toFake: ["Date"] });
    const first = await upload();
    await confirm(first.uploadId);
    await confirm((await upload()).uploadId);
    stored.set(first.publicId, { sisipan: true });
    vi.setSystemTime(Date.now() + SETTLED_MS + 1);
    await confirm((await upload()).uploadId);
    expect(stored.has(first.publicId)).toBe(false);
    expect((await rows()).map(({ id }) => id)).not.toContain(first.uploadId);
  });
});

describe("akses", () => {
  const attempts = (who: Actor | null) =>
    Promise.all([
      send(who, "POST", `${PHOTO}/uploads`),
      send(who, "PUT", PHOTO, { uploadId: crypto.randomUUID() }),
      send(who, "DELETE", PHOTO),
    ]).then((responses) => responses.map(({ status }) => status));

  it("tanpa login 401, tanpa izin 403, tanpa profil 404", async () => {
    expect(await attempts(null)).toEqual([401, 401, 401]);
    expect(await attempts(actor("budi", null))).toEqual([403, 403, 403]);
    expect(await attempts(actor("tanpa-profil"))).toEqual([404, 404, 404]);
    expect(await rows()).toEqual([]);
  });

  it("unggahan orang lain tidak bisa dipakai, juga oleh pengelola", async () => {
    const { uploadId } = await upload();
    for (const who of [budi, actor("budi", "all")])
      expect((await confirm(uploadId, who)).status).toBe(404);
    expect((await confirm(uploadId)).status).toBe(200);
    expect((await send(budi, "DELETE", PHOTO)).status).toBe(404);
    expect((await own())?.photoUrl).toBeTruthy();
  });

  it("profil yang diarsipkan tidak bisa mengubah fotonya", async () => {
    const { uploadId } = await upload();
    await env.DB.exec("UPDATE consultants SET archived_at = 1 WHERE id = 'c-ana'");
    expect(await attempts(ana)).toEqual([422, 422, 422]);
    expect((await confirm(uploadId)).status).toBe(422);
    expect(await own()).toMatchObject({ canChangePhoto: false });
  });

  it("izin unggah dibatasi per jam, juga bila diminta bersamaan", async () => {
    const statuses = await Promise.all(
      Array.from({ length: UPLOADS_PER_HOUR + 3 }, () => send(ana, "POST", `${PHOTO}/uploads`)),
    ).then((responses) => responses.map(({ status }) => status));
    expect(statuses.filter((status) => status === 201)).toHaveLength(UPLOADS_PER_HOUR);
    expect(statuses.filter((status) => status === 429)).toHaveLength(3);
    await start(budi);
  });

  it("direktori halaman depan tidak memuat foto", async () => {
    await confirm((await upload()).uploadId);
    const response = await send(null, "GET", "/api/v1/public/landing/consultants");
    expect(response.status).toBe(200);
    expect(await response.text()).not.toMatch(/cloudinary|photo/i);
  });
});

describe("penyimpanan belum diatur", () => {
  const NONE = { CLOUDINARY_CLOUD_NAME: "", CLOUDINARY_API_KEY: "", CLOUDINARY_API_SECRET: "" };

  it("fiturnya tertutup, dan bagian lain profil tetap berjalan", async () => {
    expect(await own(ana, NONE)).toMatchObject({ code: "CIC-K-0001", canChangePhoto: false });
    const response = await send(ana, "POST", `${PHOTO}/uploads`, undefined, NONE);
    expect(response.status).toBe(422);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("foto dari cloud lain tidak diberi alamat dan tidak dihapus", async () => {
    await confirm((await upload()).uploadId);
    const other = { ...READY, CLOUDINARY_CLOUD_NAME: "awan-lain" };
    expect(await own(ana, other)).not.toHaveProperty("photoUrl");
  });
});
