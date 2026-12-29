import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/atoms/Button";
import type { LandingContact, LandingContent } from "../../landing.types";
import { ctaClass, nightClass, sectionClass } from "../../styles";
import { ContactDetails } from "./ContactDetails";

/**
 * Panel ajakan biru tua dengan kartu kontak di kanan (di bawah pada 820 px ke bawah). Selama
 * layanannya belum dibuka, isinya keterangan jujur tanpa tombol.
 */
export function ContactSection({
  title,
  lead,
  actions,
  contact,
}: LandingContent["callToAction"] & { contact: LandingContact }) {
  return (
    <section id="kontak" aria-labelledby="kontak-title" className={`${sectionClass} bg-canvas`}>
      <div className="container-landing">
        <div
          className={`relative overflow-hidden rounded-sheet p-[clamp(18px,4vw,24px)] shadow-float ${nightClass}`}
        >
          <div aria-hidden="true">
            <div className="absolute -top-40 -right-30 size-100 rounded-full border-[48px] border-on-brand/5" />
            <div className="absolute -bottom-55 left-[35%] size-90 rounded-full border-[40px] border-on-brand/4" />
          </div>
          <div
            className={
              "relative grid grid-cols-1 items-center gap-8 min-[821px]:grid-cols-[minmax(0,1fr)_minmax(0,24.5rem)] min-[821px]:gap-10"
            }
          >
            <div className="px-1 pt-3 min-[821px]:py-8 min-[821px]:pl-5">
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
                      className={`focus-visible:outline-on-brand max-[480px]:w-full max-[480px]:whitespace-normal ${index === 0 ? ctaClass : ""}`}
                    >
                      {action.label}
                      {index === 0 && <ArrowRight aria-hidden="true" className="size-5" />}
                    </ButtonLink>
                  ))}
                </div>
              )}
            </div>
            <ContactDetails contact={contact} />
          </div>
        </div>
      </div>
    </section>
  );
}
