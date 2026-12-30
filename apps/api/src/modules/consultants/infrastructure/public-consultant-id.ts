/**
 * Penanda publik yang tetap untuk konsultan yang sama. ID asli memuat waktu pembuatan (UUIDv7) dan
 * dipakai di alamat internal, jadi yang keluar hanya sidiknya.
 */
export async function publicConsultantId(consultantId: string): Promise<string> {
  const text = new TextEncoder().encode(JSON.stringify(["consultant.public", consultantId]));
  const digest = await crypto.subtle.digest("SHA-256", text);
  return [...new Uint8Array(digest).slice(0, 16)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
