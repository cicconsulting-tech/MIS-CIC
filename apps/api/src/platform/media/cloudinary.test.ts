import { describe, expect, it, vi } from "vitest";
import { ExternalServiceError } from "../../kernel/app-error";
import type { MediaStorage } from "../../kernel/media-storage";
import { createCloudinary, signParams, signPath } from "./cloudinary";

const SETTINGS = {
  CLOUDINARY_CLOUD_NAME: "awan-uji",
  CLOUDINARY_API_KEY: "123",
  CLOUDINARY_API_SECRET: "rahasia-uji",
};
const PUBLIC_ID = "mis-cic/development/consultants/u1";
const ASSET = {
  asset_id: "aset1",
  public_id: PUBLIC_ID,
  format: "jpg",
  resource_type: "image",
  type: "authenticated",
  width: 320,
  height: 320,
  bytes: 20_000,
};
const answering = (answer: () => Response | Promise<Response>) => {
  const send = vi.fn(async (..._: Parameters<typeof fetch>) => answer());
  const media = createCloudinary(SETTINGS, "development", send as typeof fetch) as MediaStorage;
  return { send, media };
};

describe("tanda tangan, dengan contoh dari dokumentasi Cloudinary", () => {
  it("isian API", async () => {
    expect(await signParams({ timestamp: "1315060510" }, "abcd")).toBe(
      "a21ad0f63beb4de2e5575204b79ab90bffb02c10",
    );
    const params = {
      timestamp: "1315060510",
      public_id: "sample_image",
      eager: "w_400,h_300,c_pad|w_260,h_200,c_crop",
    };
    expect(await signParams(params, "abcd")).toBe("bfd09f95f331f558cbd1320e67aa8d488770583e");
  });

  it("alamat gambar", async () => {
    const path = "c_fill,w_300,h_250/e_grayscale/sample-authenticated.png";
    expect(await signPath(path, "abcd")).toBe("iDy_JeBq");
  });
});

describe("pengaturan", () => {
  it.each([
    ["kosong", {}],
    ["tanpa rahasia", { ...SETTINGS, CLOUDINARY_API_SECRET: "" }],
    ["rahasia di tempat kunci publik", { ...SETTINGS, CLOUDINARY_API_KEY: "rahasia-uji" }],
    ["nama cloud berisi alamat", { ...SETTINGS, CLOUDINARY_CLOUD_NAME: "x/../y" }],
  ])("tertutup bila %s", (_name, settings) => {
    expect(createCloudinary(settings, "development")).toBeNull();
  });

  it("folder setiap lingkungan terpisah", () => {
    const names = ["development", "production"].map((environment) =>
      createCloudinary(SETTINGS, environment)?.publicIdOf("consultants", "u1"),
    );
    expect(names).toEqual([PUBLIC_ID, "mis-cic/production/consultants/u1"]);
  });
});

describe("adapter", () => {
  it("izin unggah mengunci nama, jenis, ukuran, dan akses, tanpa memuat rahasianya", async () => {
    const { media } = answering(() => new Response());
    const { url, fields } = await media.signUpload(PUBLIC_ID, { size: 320, at: 1_800_000_000_999 });
    expect(url).toBe("https://api.cloudinary.com/v1_1/awan-uji/image/upload");
    const { signature, api_key, ...signed } = fields;
    expect(api_key).toBe("123");
    expect(signed).toEqual({
      allowed_formats: "jpg,png,webp",
      format: "jpg",
      overwrite: "false",
      public_id: PUBLIC_ID,
      timestamp: "1800000000",
      transformation: "c_fill,h_320,w_320",
      type: "authenticated",
    });
    expect(signature).toBe(await signParams(signed, "rahasia-uji"));
    expect(JSON.stringify(fields)).not.toContain("rahasia-uji");
  });

  it("alamat lihat hanya untuk gambar di penyimpanan yang sama", async () => {
    const { media } = answering(() => new Response());
    const ref = { publicId: PUBLIC_ID, format: "jpg", baseUrl: media.baseUrl };
    const signature = await signPath(`${PUBLIC_ID}.jpg`, "rahasia-uji");
    expect(await media.viewUrl(ref)).toBe(
      `https://res.cloudinary.com/awan-uji/image/authenticated/s--${signature}--/${PUBLIC_ID}.jpg`,
    );
    const foreign = "https://res.cloudinary.com/awan-lain/image/authenticated";
    expect(await media.viewUrl({ ...ref, baseUrl: foreign })).toBeUndefined();
  });

  it("membaca keadaan gambar, dan 404 berarti belum ada", async () => {
    const found = answering(() => Response.json(ASSET));
    expect(await found.media.find(PUBLIC_ID)).toEqual({
      assetId: "aset1",
      publicId: PUBLIC_ID,
      format: "jpg",
      width: 320,
      height: 320,
      bytes: 20_000,
    });
    expect(found.send.mock.calls[0]?.[0]).toBe(
      `https://api.cloudinary.com/v1_1/awan-uji/resources/image/authenticated/${PUBLIC_ID}`,
    );
    const missing = answering(() => Response.json({ error: {} }, { status: 404 }));
    expect(await missing.media.find(PUBLIC_ID)).toBeNull();
  });

  it("menghapus beserta salinannya, dan yang sudah tidak ada dianggap berhasil", async () => {
    for (const result of ["ok", "not found"]) {
      const { media, send } = answering(() => Response.json({ result }));
      await media.remove(PUBLIC_ID);
      const body = send.mock.calls[0]?.[1]?.body as URLSearchParams;
      expect(Object.fromEntries(body)).toMatchObject({
        invalidate: "true",
        public_id: PUBLIC_ID,
        type: "authenticated",
      });
    }
  });

  it.each([
    ["jawaban 500", () => new Response("rahasia-uji", { status: 500 })],
    ["kuota habis", () => new Response("", { status: 420 })],
    ["jaringan putus", () => Promise.reject(new TypeError("putus"))],
    ["bentuk tidak dikenal", () => Response.json({ result: "entah" })],
    ["gambar publik", () => Response.json({ ...ASSET, type: "upload" })],
    ["gambar lain", () => Response.json({ ...ASSET, public_id: "lain" })],
  ])("%s menjadi ExternalServiceError", async (_name, answer) => {
    const { media } = answering(answer);
    const error = await media.find(PUBLIC_ID).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ExternalServiceError);
    expect(String(error)).not.toContain("rahasia-uji");
  });
});
