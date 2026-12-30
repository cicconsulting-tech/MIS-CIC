import { ArrowLeft, Globe, type LucideIcon, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Brand } from "@/components/atoms/Brand";
import { NetworkPattern } from "./NetworkPattern";

export type AuthPanel = {
  title: string;
  lead: string;
  items: readonly { icon: LucideIcon; title: string; detail: string }[];
  /** Keterangan kecil di bawah kartu. */
  note?: string;
};

type Props = {
  title: string;
  lead: string;
  /** Penanda di samping judul, misalnya "Akses Khusus". */
  badge?: string;
  /** Navigasi antarhalaman masuk. Boleh kosong, misalnya di tengah pendaftaran. */
  tabs?: ReactNode;
  children: ReactNode;
  panel: AuthPanel;
  homeHref: string;
  compactMobile?: boolean;
};

/**
 * Kerangka halaman masuk: isi di kiri dan panel gelap di kanan, masing-masing separuh layar. Di HP
 * hanya isinya yang tampil. Tidak mengenal login, akun, atau alamat selain yang diberikan.
 */
export function AuthLayout({
  title,
  lead,
  badge,
  tabs,
  children,
  panel,
  homeHref,
  compactMobile = false,
}: Props) {
  return (
    <div className="grid min-h-dvh desktop:grid-cols-2">
      <main className="flex min-w-0 flex-col bg-linear-to-br from-surface to-canvas max-desktop:p-5 desktop:px-[clamp(2rem,5vw,5rem)] desktop:py-8">
        <a
          href={homeHref}
          className="inline-flex min-h-11 items-center gap-2 self-start text-base text-ink-soft hover:text-brand"
        >
          <ArrowLeft size={18} aria-hidden="true" /> Kembali ke Beranda
        </a>
        <div
          className={
            "flex w-full max-w-134 grow flex-col justify-center gap-6 py-8 " +
            (compactMobile ? "max-desktop:justify-start max-desktop:gap-4 max-desktop:py-5" : "")
          }
        >
          <Brand variant="large" />
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1 className="text-[1.75rem] leading-tight font-bold desktop:text-[2rem]">
                {title}
              </h1>
              {badge && (
                <span className="rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold text-accent-ink">
                  {badge}
                </span>
              )}
            </div>
            <p className="mt-2 text-base text-ink-soft">{lead}</p>
          </div>
          {tabs}
          {children}
        </div>
        <footer className="w-full max-w-134 border-t border-line pt-4 text-sm text-ink-soft">
          © {new Date().getFullYear()} CORe ISEC Consulting. Semua hak dilindungi.
        </footer>
      </main>
      <aside
        aria-label={panel.title}
        className="relative isolate hidden min-w-0 flex-col overflow-hidden bg-ink px-[clamp(2rem,4.5vw,5rem)] py-8 text-on-brand desktop:flex"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_80%_10%,var(--color-brand)_0%,transparent_58%)] opacity-60"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_8%_78%,var(--color-accent)_0%,transparent_36%)] opacity-20"
        />
        <NetworkPattern />
        <div className="flex w-full max-w-3xl grow flex-col justify-center py-8">
          <h2 className="text-[clamp(1.75rem,2.6vw,2.5rem)] leading-tight font-bold">
            {panel.title}
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-on-brand/85">{panel.lead}</p>
          <ul className="mt-8 grid gap-4">
            {panel.items.map(({ icon: Icon, title: name, detail }) => (
              <li
                key={name}
                className="flex items-center gap-4 rounded-card border border-on-brand/20 bg-on-brand/10 p-4"
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-control border border-on-brand/15 bg-on-brand/10 text-chart-3">
                  <Icon size={24} aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold">{name}</h3>
                  <p className="mt-0.5 text-base text-on-brand/85">{detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-on-brand/85">
          <p className="flex items-center gap-2">
            {panel.note && (
              <>
                <ShieldCheck size={16} aria-hidden="true" className="shrink-0" />
                {panel.note}
              </>
            )}
          </p>
          <p className="flex items-center gap-2 rounded-control border border-on-brand/20 bg-on-brand/10 px-3 py-2">
            <Globe size={16} aria-hidden="true" /> coreisecconsulting.my.id
          </p>
        </div>
      </aside>
    </div>
  );
}
