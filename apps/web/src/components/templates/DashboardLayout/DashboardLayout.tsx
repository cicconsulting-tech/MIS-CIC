import { type MouseEvent, type ReactNode, useRef } from "react";

type Props = {
  /** Merek lengkap di menu samping desktop. */
  brand: ReactNode;
  /** Merek singkat di header (logo saja). */
  compactBrand: ReactNode;
  /** Menu utama: menu samping di desktop, bilah bawah di HP. */
  navigation: ReactNode;
  /** Bagian bawah menu samping desktop, selalu terlihat. Tidak tampil di HP. */
  sidebarFooter: ReactNode;
  /** Keterangan letak halaman di kiri header desktop. */
  location?: ReactNode;
  /** Menu akun di kanan header. */
  account: ReactNode;
  children: ReactNode;
};

/**
 * Kerangka dashboard: tautan "Langsung ke isi", menu, header, dan isi selebar paling banyak
 * 1280 px (V-10). Hanya tata letak; data pengguna, izin, dan routing diisi oleh `app/AppLayout`.
 */
export function DashboardLayout({
  brand,
  compactBrand,
  navigation,
  sidebarFooter,
  location,
  account,
  children,
}: Props) {
  const main = useRef<HTMLElement>(null);

  /**
   * Hanya memindahkan fokus. Bila dibiarkan, browser menambah `#konten` ke riwayat tanpa lewat
   * router, sehingga router kehilangan jejak alamat itu dan filter yang sedang dipakai bisa hilang.
   */
  function skipToContent(event: MouseEvent) {
    event.preventDefault();
    main.current?.focus();
  }

  return (
    <div className="min-h-dvh desktop:grid desktop:grid-cols-[15rem_minmax(0,1fr)]">
      {/* biome-ignore lint/a11y/useValidAnchor: tetap tautan ke bagian halaman; lihat skipToContent */}
      <a
        href="#konten"
        onClick={skipToContent}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-40 focus:rounded-control focus:bg-surface focus:p-3"
      >
        Langsung ke isi
      </a>

      <div className="z-20 border-line bg-surface max-desktop:fixed max-desktop:inset-x-0 max-desktop:bottom-0 max-desktop:border-t max-desktop:bg-surface/95 max-desktop:px-1.5 max-desktop:pt-1.5 max-desktop:pb-safe max-desktop:backdrop-blur-md desktop:sticky desktop:top-0 desktop:flex desktop:h-dvh desktop:flex-col desktop:border-r desktop:pb-3">
        <div className="flex h-17 shrink-0 items-center border-b border-line px-5.5 max-desktop:hidden">
          {brand}
        </div>
        {/* Hanya menunya yang bergulir. Jarak atas dan bawah memberi tempat bagi cincin fokus. */}
        <div className="desktop:min-h-0 desktop:flex-1 desktop:overflow-y-auto desktop:overscroll-contain desktop:px-3 desktop:py-3">
          {navigation}
        </div>
        <div className="mx-3 shrink-0 border-t border-line pt-3 max-desktop:hidden">
          {sidebarFooter}
        </div>
      </div>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-3.5 py-2.5 desktop:h-17 desktop:px-8 desktop:py-0">
          <div className="flex min-w-0 items-center gap-3">
            {compactBrand}
            <div className="min-w-0 max-desktop:hidden">{location}</div>
          </div>
          {account}
        </header>

        <main
          ref={main}
          id="konten"
          tabIndex={-1}
          className="mx-auto w-full max-w-page px-3.5 pt-4.5 pb-nav focus-visible:outline-none desktop:px-8 desktop:pt-7 desktop:pb-15"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
