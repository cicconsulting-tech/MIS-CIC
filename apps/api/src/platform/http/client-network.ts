/**
 * Kunci pembatasan laju untuk pengunjung tanpa akun. Satu pelanggan IPv6 biasanya memegang satu
 * blok /64, jadi yang dipakai hanya blok itu. Alamatnya tidak pernah disimpan atau dicatat.
 */
export function clientNetwork(headers: Headers): string {
  const address = headers.get("CF-Connecting-IP") ?? "";
  if (!address.includes(":")) return address || "tanpa-alamat";
  const [head = "", tail] = address.toLowerCase().split("::");
  const left = head.split(":").filter(Boolean);
  const right = (tail ?? "").split(":").filter(Boolean);
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  return [...left, ...Array<string>(zeros).fill("0"), ...right]
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ""))
    .join(":");
}
