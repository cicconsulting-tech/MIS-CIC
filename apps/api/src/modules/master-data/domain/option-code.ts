/** Untuk nama yang tidak menyisakan huruf atau angka, misalnya hanya tanda baca suara Jepang. */
export const NO_CODE = "Nama ini tidak bisa dijadikan kode. Pakai huruf atau angka biasa.";

/**
 * "Legal & Akad" menjadi "legal-akad". Kode dipakai di file impor, jadi tidak berubah lagi. Bisa
 * kosong walau namanya lolos pemeriksaan isian; pemanggil wajib menolaknya sebelum menyimpan.
 */
export function optionCode(label: string): string {
  return label
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
}
