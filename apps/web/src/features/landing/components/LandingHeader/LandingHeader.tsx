import { ArrowRight, Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/atoms/Brand";
import { Button, ButtonLink } from "@/components/atoms/Button";
import { loginHref } from "../../content";
import type { LandingLink, LandingSection } from "../../landing.types";
import { ctaClass } from "../../styles";

const menuId = "menu-bagian";

/**
 * Bilah atas mengambang yang menempel saat digulir; hero menerus di belakangnya (margin bawah
 * negatif setinggi bilah). Di 960 px ke bawah link bagian pindah ke menu yang dibuka lewat tombol.
 */
export function LandingHeader({
  sections,
  register,
}: {
  sections: readonly LandingSection[];
  register?: LandingLink | undefined;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [isOpen]);

  return (
    <header className="pointer-events-none sticky top-0 z-20 -mb-18 pt-3 desktop:-mb-20">
      <div className="container-landing">
        <nav
          aria-label="Menu halaman depan"
          className="pointer-events-auto relative flex min-h-15 items-center justify-between gap-2 rounded-panel border border-line bg-surface/92 px-3 shadow-bar backdrop-blur-[10px] desktop:min-h-17 desktop:px-5"
        >
          <a
            href="#top"
            aria-label="CORe ISEC Consulting, ke atas halaman"
            className="flex min-h-11 items-center"
          >
            <Brand collapse />
          </a>
          <div className="flex items-center gap-1 max-wide:hidden">
            {sections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="inline-flex min-h-10 items-center rounded-control px-3.5 font-medium text-ink hover:bg-brand-soft hover:text-brand"
              >
                {section.label}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <ButtonLink href={loginHref} variant="secondary" size="base">
              Masuk
            </ButtonLink>
            {register && (
              <ButtonLink href={register.href} size="base" className={ctaClass}>
                <span>
                  Gabung <span className="max-desktop:sr-only">member</span>
                </span>
                <ArrowRight aria-hidden="true" className="size-4 max-desktop:hidden" />
              </ButtonLink>
            )}
            <Button
              ref={toggle}
              variant="ghost"
              size="base"
              aria-expanded={isOpen}
              aria-controls={menuId}
              aria-label={isOpen ? "Tutup menu" : "Buka menu"}
              onClick={() => setIsOpen(!isOpen)}
              className="min-w-11 text-ink wide:hidden"
            >
              {isOpen ? (
                <X aria-hidden="true" className="size-5" />
              ) : (
                <Menu aria-hidden="true" className="size-5" />
              )}
            </Button>
          </div>
          <div
            id={menuId}
            hidden={!isOpen}
            className="absolute inset-x-0 top-full mt-2 rounded-panel border border-line bg-surface p-2 shadow-panel wide:hidden"
          >
            {isOpen &&
              sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  onClick={() => setIsOpen(false)}
                  className="flex min-h-12 items-center rounded-control px-4 text-base font-medium text-ink hover:bg-brand-soft hover:text-brand"
                >
                  {section.label}
                </a>
              ))}
          </div>
        </nav>
      </div>
    </header>
  );
}
