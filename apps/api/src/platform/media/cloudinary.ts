import { z } from "zod";
import { ExternalServiceError } from "../../kernel/app-error";
import type { MediaAsset, MediaRef, MediaStorage } from "../../kernel/media-storage";

const API = "https://api.cloudinary.com/v1_1";
const DELIVERY = "https://res.cloudinary.com";
/** Gambar privat: tanpa tanda tangan di alamatnya, Cloudinary menolak. */
const TYPE = "authenticated";

const assetSchema = z.object({
  asset_id: z.string().min(1),
  public_id: z.string(),
  format: z.string(),
  resource_type: z.literal("image"),
  type: z.literal(TYPE),
  width: z.number(),
  height: z.number(),
  bytes: z.number(),
});
const removedSchema = z.object({ result: z.enum(["ok", "not found"]) });

const sha1 = async (text: string) =>
  new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text)));

/** Tanda tangan API: isian diurutkan menurut nama, digabung `&`, lalu rahasianya. */
export async function signParams(params: Record<string, string>, secret: string): Promise<string> {
  const text = Object.keys(params)
    .sort()
    .map((name) => `${name}=${params[name]}`)
    .join("&");
  return [...(await sha1(text + secret))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/** Tanda tangan alamat gambar: delapan huruf pertama dari base64url. */
export async function signPath(path: string, secret: string): Promise<string> {
  return btoa(String.fromCharCode(...(await sha1(path + secret))))
    .slice(0, 8)
    .replaceAll("+", "-")
    .replaceAll("/", "_");
}

export type CloudinarySettings = {
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
};

/**
 * Null bila belum diatur lengkap, atau rahasianya terisi di tempat yang dikirim ke browser. Fiturnya
 * lalu tertutup, dan bagian lain aplikasi tetap berjalan.
 */
export function createCloudinary(
  settings: CloudinarySettings,
  environment: string,
  send: typeof fetch = (...request) => fetch(...request),
): MediaStorage | null {
  const cloud = settings.CLOUDINARY_CLOUD_NAME;
  const key = settings.CLOUDINARY_API_KEY;
  const secret = settings.CLOUDINARY_API_SECRET;
  if (!cloud || !key || !secret || secret === key || secret === cloud) return null;
  if (!/^[\w-]+$/.test(cloud)) return null;
  const baseUrl = `${DELIVERY}/${cloud}/image/${TYPE}`;

  /** Isi jawaban yang gagal tidak ikut dicatat; bisa memuat nama aset. */
  async function call(path: string, init: RequestInit): Promise<unknown> {
    try {
      const response = await send(`${API}/${cloud}/${path}`, {
        ...init,
        redirect: "manual",
        signal: AbortSignal.timeout(8_000),
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`Cloudinary menjawab ${response.status}`);
      return await response.json();
    } catch (error) {
      throw new ExternalServiceError("Penyimpanan foto sedang tidak bisa dihubungi. Coba lagi.", {
        cause: error,
      });
    }
  }
  const parse = <T>(schema: z.ZodType<T>, body: unknown): T => {
    const { data, error } = schema.safeParse(body);
    if (error)
      throw new ExternalServiceError("Penyimpanan foto memberi jawaban yang tidak dikenal.");
    return data;
  };
  const signed = async (params: Record<string, string>) => ({
    ...params,
    api_key: key,
    signature: await signParams(params, secret),
  });
  const seconds = (at: number) => String(Math.floor(at / 1000));

  return {
    baseUrl,
    publicIdOf: (kind, id) => `mis-cic/${environment}/${kind}/${id}`,

    async signUpload(publicId, { size, at }) {
      return {
        url: `${API}/${cloud}/image/upload`,
        fields: await signed({
          allowed_formats: "jpg,png,webp",
          // Disimpan ulang oleh Cloudinary, jadi ukuran dan isinya tidak bergantung pada browser.
          format: "jpg",
          transformation: `c_fill,h_${size},w_${size}`,
          // Nama yang sudah terisi tidak bisa ditimpa dengan izin yang sama.
          overwrite: "false",
          public_id: publicId,
          timestamp: seconds(at),
          type: TYPE,
        }),
      };
    },

    async find(publicId): Promise<MediaAsset | null> {
      const body = await call(`resources/image/${TYPE}/${publicId}`, {
        headers: { Authorization: `Basic ${btoa(`${key}:${secret}`)}` },
      });
      if (body === null) return null;
      const asset = parse(assetSchema, body);
      if (asset.public_id !== publicId)
        throw new ExternalServiceError("Penyimpanan foto memberi jawaban yang tidak dikenal.");
      const { asset_id: assetId, format, width, height, bytes } = asset;
      return { assetId, publicId, format, width, height, bytes };
    },

    async remove(publicId) {
      const fields = await signed({
        // Salinan di jaringan pengiriman ikut dihapus.
        invalidate: "true",
        public_id: publicId,
        timestamp: seconds(Date.now()),
        type: TYPE,
      });
      const body = await call("image/destroy", {
        method: "POST",
        body: new URLSearchParams(fields),
      });
      if (body !== null) parse(removedSchema, body);
    },

    async viewUrl({ publicId, baseUrl: stored, format }: MediaRef) {
      if (stored !== baseUrl) return undefined;
      const path = `${publicId}.${format}`;
      return `${baseUrl}/s--${await signPath(path, secret)}--/${path}`;
    },
  };
}
