import { ArrowUpRight, Globe, Sparkle, Star } from "lucide-react";
import { logoMark } from "@/components/atoms/Brand";
import { ButtonLink } from "@/components/atoms/Button";
import type { LandingFigure, LandingHero } from "../../landing.types";
import { StatCard } from "./StatCard";

const ring = "absolute rounded-full border-solid";

/** Lengkungan besar di latar dan gradien biru ke krem. Hiasan saja. */
function Backdrop() {
  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(110deg,color-mix(in_srgb,var(--color-brand-soft)_75%,var(--color-surface)),var(--color-surface)_45%,color-mix(in_srgb,var(--color-accent-soft)_85%,var(--color-surface)))]" />
      <div className={`${ring} -top-75 -right-55 size-160 border-[70px] border-brand/5`} />
      <div className={`${ring} -right-40 -bottom-70 size-150 border-[60px] border-accent/6`} />
      <div className={`${ring} -bottom-60 -left-65 size-120 border-[60px] border-brand/6`} />
    </div>
  );
}

/**
 * Hero dua kolom (satu kolom di 820 px ke bawah) dengan logo resmi dalam lingkaran. Kartu angka
 * melayang hanya tampil untuk angka yang ada; tanpa angka, lingkarannya tetap utuh.
 */
export function HeroSection({
  label,
  title,
  highlight,
  lead,
  trust,
  primary,
  secondary,
  figures,
  isWaiting = false,
}: LandingHero & {
  figures: readonly LandingFigure[];
  /** Teksnya masih ditunggu: tempatnya tetap ada supaya susunannya tidak melompat. */
  isWaiting?: boolean;
}) {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative pt-30 pb-[clamp(48px,6vw,88px)] desktop:pt-36"
    >
      <Backdrop />
      <div className="container-landing relative grid items-center gap-12 min-[821px]:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className={isWaiting ? "invisible" : undefined}>
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-medium text-ink shadow-hover">
            <Sparkle aria-hidden="true" className="size-4 fill-brand text-brand" />
            {label}
          </p>
          <h1
            id="hero-title"
            className="mt-6 font-display text-[clamp(2rem,3.3vw,2.75rem)] leading-[1.2] font-extrabold tracking-[-0.03em] text-balance text-ink"
          >
            {title}{" "}
            <span className="bg-[linear-gradient(90deg,var(--color-brand),color-mix(in_srgb,var(--color-accent-ink)_92%,var(--color-ink)))] bg-clip-text text-transparent min-[821px]:block min-[821px]:w-fit">
              {highlight}
            </span>
          </h1>
          <p className="mt-5 max-w-[34em] text-lg leading-relaxed text-pretty text-ink/80">
            {lead}
          </p>
          {trust && (
            <p className="mt-5 flex items-center gap-2 text-base text-ink/80">
              <Star aria-hidden="true" className="size-5 fill-chart-5 text-chart-5" />
              {trust}
            </p>
          )}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <ButtonLink
              href={primary.href}
              size="lg"
              className="bg-[linear-gradient(100deg,var(--color-brand-strong),var(--color-brand))] shadow-float max-[480px]:w-full"
            >
              {primary.label}
              <ArrowUpRight aria-hidden="true" className="size-5" />
            </ButtonLink>
            {secondary && (
              <ButtonLink
                href={secondary.href}
                size="lg"
                variant="secondary"
                className="max-[480px]:w-full"
              >
                <Globe aria-hidden="true" className="size-5" />
                {secondary.label}
              </ButtonLink>
            )}
          </div>
        </div>
        <div className="relative mx-auto aspect-square w-full max-w-125">
          <div aria-hidden="true" className="absolute inset-0 grid place-items-center">
            <div className="absolute inset-0 rounded-full border border-surface bg-surface/35" />
            <div className="absolute inset-[7%] rounded-full border-2 border-surface bg-[linear-gradient(140deg,var(--color-brand-soft),var(--color-surface)_45%,var(--color-accent-soft))] shadow-float" />
            <img
              src={logoMark.large}
              alt=""
              width={512}
              height={512}
              decoding="async"
              className="relative h-auto w-[58%] drop-shadow-[0_18px_24px_rgb(11_63_154/0.18)]"
            />
          </div>
          {figures.length > 0 && (
            <ul aria-label="Angka ringkas">
              {figures.map((figure) => (
                <StatCard key={figure.key} figure={figure} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
