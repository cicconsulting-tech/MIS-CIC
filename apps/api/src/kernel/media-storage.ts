/** Penunjuk ke satu gambar. Inilah yang disimpan di D1; isi gambarnya tidak pernah. */
export type MediaRef = {
  publicId: string;
  /** Alamat dasar tempat gambarnya disimpan, tanpa tanda tangan. */
  baseUrl: string;
  format: string;
};

/** Keadaan gambar menurut penyimpanannya sendiri, bukan menurut browser. */
export type MediaAsset = {
  assetId: string;
  publicId: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
};

/** Penyimpanan gambar privat. Kesalahannya selalu `ExternalServiceError`. */
export interface MediaStorage {
  readonly baseUrl: string;
  /** Nama baru di folder lingkungan ini. */
  publicIdOf(kind: string, id: string): string;
  /** Izin mengunggah satu gambar persegi `size` piksel ke nama itu, langsung dari browser. */
  signUpload(
    publicId: string,
    image: { size: number; at: number },
  ): Promise<{ url: string; fields: Record<string, string> }>;
  find(publicId: string): Promise<MediaAsset | null>;
  /** Yang sudah tidak ada dianggap berhasil dihapus. */
  remove(publicId: string): Promise<void>;
  /**
   * Alamat untuk melihat gambarnya. Hanya untuk jawaban yang sudah memeriksa izin; jangan disimpan.
   * `undefined` bila gambarnya milik penyimpanan lain, misalnya data dari lingkungan lain.
   */
  viewUrl(ref: MediaRef): Promise<string | undefined>;
}
