import { ArrowLeft, FileText, MessageCircle, Shield, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Brand } from "@/components/atoms/Brand";

const services = [
  {
    icon: Users,
    title: "Pendampingan Profesional",
    detail: "Konsultan berpengalaman siap mendampingi bisnis Anda.",
  },
  {
    icon: Shield,
    title: "Keamanan Informasi",
    detail: "Lindungi data dan pahami kebutuhan kepatuhan bisnis Anda.",
  },
  {
    icon: FileText,
    title: "Manajemen dan Laporan",
    detail: "Pantau perkembangan dan akses laporan dalam satu portal.",
  },
];

export function MemberEntryLayout({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-canvas desktop:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="flex min-w-0 flex-col bg-linear-to-br from-surface to-canvas px-5 py-5 sm:px-8 desktop:px-[clamp(2rem,5vw,5rem)] desktop:py-8">
        <a
          href="/"
          className="inline-flex min-h-11 items-center gap-2 self-start text-base text-ink-soft hover:text-brand"
        >
          <ArrowLeft size={19} aria-hidden="true" /> Kembali ke Beranda
        </a>
        <div className="mx-auto flex w-full max-w-md grow flex-col justify-center gap-6 py-12 desktop:py-10">
          <div className="mb-2 flex justify-center [&_img]:size-14 desktop:[&_img]:size-18 [&_span_span_span:first-child]:text-[1.5rem] desktop:[&_span_span_span:first-child]:text-[1.8rem]">
            <Brand />
          </div>
          {children}
        </div>
        <footer className="mx-auto w-full max-w-md border-t border-line pt-3 text-center text-sm text-ink-soft">
          <div className="flex flex-wrap items-center justify-center gap-x-3">
            <details className="group">
              <summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 font-medium text-brand">
                <MessageCircle size={17} aria-hidden="true" /> Butuh bantuan?
              </summary>
              <p className="mb-3">Hubungi Admin CIC jika Anda mengalami kendala masuk.</p>
            </details>
            <a
              href="/app/masuk"
              className="inline-flex min-h-11 items-center font-medium text-brand underline"
            >
              Masuk Internal
            </a>
          </div>
          <p className="mt-1">© {new Date().getFullYear()} CORe ISEC Consulting</p>
        </footer>
      </div>
      <aside
        className="relative isolate hidden min-w-0 flex-col justify-center overflow-hidden bg-ink px-[clamp(2.5rem,5vw,6rem)] py-12 text-on-brand desktop:flex"
        aria-label="Layanan CIC"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_85%_12%,var(--color-brand)_0%,transparent_56%),radial-gradient(ellipse_at_10%_100%,var(--color-brand)_0%,transparent_46%)] opacity-65"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle,var(--color-chart-3)_1px,transparent_1.5px)] bg-size-[48px_48px] opacity-20"
        />
        <div className="mx-auto w-full max-w-3xl">
          <h2 className="font-display text-[clamp(2rem,3.25vw,3.4rem)] leading-tight font-bold">
            Solusi Keamanan &amp; Konsultasi Bisnis Terpercaya
          </h2>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-on-brand/90">
            Satu platform untuk menjaga keamanan data, mengelola kepatuhan, dan mendukung
            pertumbuhan bisnis Anda.
          </p>
          <ul className="mt-8 grid gap-3">
            {services.map(({ icon: Icon, title, detail }) => (
              <li
                key={title}
                className="flex items-center gap-4 rounded-panel border border-on-brand/20 bg-on-brand/10 p-4"
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-control bg-on-brand/12">
                  <Icon size={24} aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold">{title}</h3>
                  <p className="mt-0.5 text-sm leading-relaxed text-on-brand/90">{detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </main>
  );
}
