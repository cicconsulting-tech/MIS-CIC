import type { DataRouter } from "react-router";
import { TURNSTILE_SETTINGS } from "@/lib/turnstile-settings";

/**
 * Aturan keamanan (CSP) melekat pada dokumen, bukan pada alamat: berpindah di dalam aplikasi tetap
 * memakai aturan halaman yang pertama dimuat. Hanya pengaturan pendaftaran yang boleh memuat Turnstile
 * (`public/_headers`), jadi setiap perpindahan yang melewati batasnya memuat ulang dokumen.
 *
 * Dipasang di router, supaya menu, tombol, pengalihan, serta Kembali dan Maju semuanya tercakup.
 */
export function keepDocumentPolicy(
  router: DataRouter,
  root: HTMLElement,
  reload: () => void,
): void {
  const isSettings = ({ pathname }: { pathname: string }) => pathname === TURNSTILE_SETTINGS;
  const loadedForSettings = isSettings(router.state.location);
  router.subscribe(({ location }) => {
    if (isSettings(location) === loadedForSettings) return;
    // Layar tujuannya tidak sempat tampil di bawah aturan halaman lama.
    root.hidden = true;
    reload();
  });
}
