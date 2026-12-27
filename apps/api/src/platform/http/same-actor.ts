import { EXPECTED_ACTOR_HEADER } from "@cic/contracts";
import { createMiddleware } from "hono/factory";
import { ActorMismatchError, ConflictError } from "../../kernel/app-error";
import type { HttpEnv } from "./http-env";

/**
 * Setiap pembacaan dan penulisan menyebut pengguna yang membuka layarnya. Cookie sesi dipakai bersama
 * semua tab, jadi tanpa ini data pengguna yang sekarang masuk bisa tampil di layar pengguna
 * sebelumnya, atau isian satu pengguna tersimpan atas nama pengguna lain.
 *
 * Dibandingkan dengan aktor dari request yang sama, sehingga tidak ada jeda antara pemeriksaan dan
 * pembacaan atau penyimpanan. Pasang sesudah pemeriksaan izin dan sebelum `validate`. Ini bukan
 * pengganti login atau izin, dan header yang tidak ada juga ditolak.
 *
 * Aplikasi sekarang selalu menyebutnya, jadi pembacaan tanpa header datang dari tab yang dibuka
 * sebelum pembaruan. Jawabannya sengaja `CONFLICT`: versi lama menampilkan pesannya lalu berhenti.
 * Dengan `ACTOR_MISMATCH`, versi itu memuat ulang identitas dan bisa meminta tanpa henti.
 */
export const sameActor = createMiddleware<HttpEnv>(async (c, next) => {
  const isRead = c.req.method === "GET" || c.req.method === "HEAD";
  const opener = c.req.header(EXPECTED_ACTOR_HEADER);
  if (isRead && opener === undefined)
    throw new ConflictError("Aplikasi di tab ini versi lama. Muat ulang halaman ini.");
  if (opener !== c.get("actor").userId)
    throw new ActorMismatchError(
      `Akun yang masuk sudah berganti. ${isRead ? "Muat ulang halaman ini." : "Tidak ada yang disimpan."}`,
    );
  await next();
});
