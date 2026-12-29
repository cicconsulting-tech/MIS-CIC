import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/atoms/Button";
import type { LandingContent } from "../../landing.types";
import { ctaClass, nightClass, sectionClass } from "../../styles";
import { ContactDetails } from "./ContactDetails";

/**
 * Panel ajakan biru tua; kontak di kanan (di bawah pada 820 px ke bawah). Selama layanannya belum
 * dibuka, hanya berisi keterangan jujur, tanpa tombol dan tanpa daftar kontak.
 */
export function ContactSection({ title, lead, actions, details }: LandingContent["contact"]) {
  return (
    <section id="kontak" aria-labelledby="kontak-title" className={`${sectionClass} bg-canvas`}>
      <div className="container-landing">
        <div
          className={`relative overflow-hidden rounded-sheet p-[clamp(24px,4vw,48px)] shadow-float ${nightClass}`}
        >
          <div aria-hidden="true">
            <div className="absolute -top-40 -right-30 size-100 rounded-full border-[48px] border-on-brand/5" />
            <div className="absolute -bottom-55 left-[35%] size-90 rounded-full border-[40px] border-on-brand/4" />
          </div>
          <div
            className={`relative grid items-center gap-10 ${details ? "min-[821px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" : ""}`}
          >
            <div>
              <h2 id="kontak-title" className="heading-section leading-tight text-balance">
                {title}
              </h2>
              <p className="mt-4 max-w-[36em] text-lg leading-relaxed text-on-brand/85">{lead}</p>
              {actions && (
                <div className="mt-7 flex flex-wrap gap-3">
                  {actions.map((action, index) => (
                    <ButtonLink
                      key={action.label}
                      href={action.href}
                      size="lg"
                      variant={index === 0 ? "primary" : "secondary"}
                      className={`focus-visible:outline-on-brand max-[480px]:w-full ${index === 0 ? ctaClass : ""}`}
                    >
                      {action.label}
                      {index === 0 && <ArrowRight aria-hidden="true" className="size-5" />}
                    </ButtonLink>
                  ))}
                </div>
              )}
            </div>
            {details && <ContactDetails details={details} />}
          </div>
        </div>
      </div>
    </section>
  );
}
