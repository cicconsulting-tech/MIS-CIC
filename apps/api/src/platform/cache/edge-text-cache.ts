export interface TextCache {
  read(key: readonly string[]): Promise<string | null>;
  write(key: readonly string[], text: string): Promise<void>;
}

/**
 * Cache API: gratis, tersimpan per lokasi Cloudflare, dan tidak bisa dihapus serentak. Karena itu
 * kuncinya harus memuat versi datanya, bukan mengandalkan penghapusan.
 *
 * Isinya dipakai bersama semua Worker di domain yang sama, termasuk development dan production,
 * jadi `scope` wajib memuat nama lingkungan. Host-nya karangan supaya tidak bisa diminta dari luar.
 */
export function createEdgeTextCache(scope: readonly string[], maxAgeSeconds: number): TextCache {
  const address = (key: readonly string[]) =>
    `https://cache.internal/${[...scope, ...key].map(encodeURIComponent).join("/")}`;
  return {
    // Cache hanya penghemat. Bila gagal, datanya dibaca dari database.
    read: async (key) => {
      try {
        return (await (await caches.default.match(address(key)))?.text()) ?? null;
      } catch {
        return null;
      }
    },
    write: async (key, text) => {
      try {
        const headers = { "Cache-Control": `max-age=${maxAgeSeconds}` };
        await caches.default.put(address(key), new Response(text, { headers }));
      } catch {
        // Permintaan berikutnya mencoba lagi.
      }
    },
  };
}
