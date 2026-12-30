import { createMiddleware } from "hono/factory";
import type { HttpEnv } from "./http-env";

/**
 * Cache untuk jawaban publik yang sama bagi semua orang; jangan dipakai di route setelah login.
 * Browser menyimpan satu menit dan Cloudflare lima menit, jadi profil yang ditarik hilang paling
 * lama sekitar enam menit. Parameter alamat diabaikan supaya tidak bisa dipakai melewati cache.
 */
export const publicCache = createMiddleware<HttpEnv>(async (c, next) => {
  const key = new Request(new URL(c.req.path, c.req.url));
  const saved = await caches.default.match(key);
  // Dibungkus ulang karena header dari cache tidak bisa diubah middleware berikutnya.
  if (saved) return new Response(saved.body, saved);
  await next();
  if (c.res.status !== 200) return;
  c.header("Cache-Control", "public, max-age=60, s-maxage=300");
  await caches.default.put(key, c.res.clone());
});
