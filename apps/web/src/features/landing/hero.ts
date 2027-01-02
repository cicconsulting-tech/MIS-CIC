import { type LandingHeroText, publicLandingResponseSchema } from "@cic/contracts";
import { useEffect, useState } from "react";
import type { LandingHero } from "./landing.types";

/** Teks yang diatur Super Admin; `null` bila belum diatur. Tanpa sesi. */
export async function loadHeroText(signal: AbortSignal): Promise<LandingHeroText | null> {
  const response = await fetch("/api/v1/public/landing", {
    method: "GET",
    credentials: "omit",
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) throw new Error("Teks halaman depan tidak tersedia.");
  return publicLandingResponseSchema.parse(await response.json()).data.hero;
}

const withText = (hero: LandingHero, text: LandingHeroText | null): LandingHero => {
  if (!text) return hero;
  const { primaryLabel, ...rest } = text;
  return { ...hero, ...rest, primary: { ...hero.primary, label: primaryLabel } };
};

/** Lama menunggu teks yang diatur sebelum teks bawaan ditampilkan. */
export const HERO_WAIT_MS = 1_000;

/**
 * Teks bawaan ditahan sebentar supaya tidak berkedip berganti isi. Bila server lambat atau gagal,
 * teks bawaan yang tampil; jawaban yang terlambat tetap dipakai.
 */
export function useHero(
  hero: LandingHero,
  load: ((signal: AbortSignal) => Promise<LandingHeroText | null>) | undefined,
) {
  const [text, setText] = useState<LandingHeroText | null>(null);
  const [isWaiting, setWaiting] = useState(load !== undefined);

  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    const stopWaiting = () => setWaiting(false);
    const timer = setTimeout(stopWaiting, HERO_WAIT_MS);
    void load(controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) setText(loaded);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) stopWaiting();
      });
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [load]);

  return { hero: withText(hero, text), isWaiting };
}
