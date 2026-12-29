import { type LucideIcon, Mail, MapPin, Phone, Sparkle } from "lucide-react";
import type { ReactNode } from "react";
import type { LandingContact } from "../../landing.types";
import { IconTile } from "../IconTile";
import { SocialLinks } from "../SocialLinks";

const linkClass = "hover:text-brand hover:underline";

function Row({
  icon,
  title,
  detail,
  badge,
}: {
  icon: LucideIcon;
  title: ReactNode;
  detail?: ReactNode;
  badge?: string | undefined;
}) {
  return (
    <li className="flex items-center gap-3">
      <IconTile icon={icon} size="sm" />
      <div className="min-w-0 flex-1 leading-snug">
        <p className="text-sm font-semibold wrap-anywhere">{title}</p>
        {detail && <p className="mt-0.5 text-small wrap-anywhere text-ink-soft">{detail}</p>}
      </div>
      {badge && (
        <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-success/10 px-2.5 py-1 text-xs font-medium text-success">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
          {badge}
        </span>
      )}
    </li>
  );
}

/** Kartu putih berisi kontak resmi dan media sosial. Baris tanpa data tidak digambar. */
export function ContactDetails({ contact }: { contact: LandingContact }) {
  const { whatsapp, email, website, address, socials } = contact;
  return (
    <div className="rounded-panel bg-surface p-5 text-ink shadow-panel max-[480px]:p-4">
      <ul aria-label="Kontak resmi" className="space-y-4">
        {whatsapp && (
          <Row
            icon={Phone}
            title="WhatsApp"
            detail={
              <a href={whatsapp.href} rel="noreferrer" className={linkClass}>
                {whatsapp.number}
              </a>
            }
            badge={whatsapp.badge}
          />
        )}
        {email && (
          <Row
            icon={Mail}
            title={
              <a href={`mailto:${email}`} className={linkClass}>
                {email}
              </a>
            }
            detail={website}
          />
        )}
        {address && <Row icon={MapPin} title={address.place} detail={address.area} />}
      </ul>
      {socials && (
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="mb-1 flex items-center gap-2 font-sans text-small font-semibold tracking-[0.04em]">
            <Sparkle aria-hidden="true" className="size-3.5 fill-accent text-accent" />
            MEDIA SOSIAL
          </h3>
          <SocialLinks accounts={socials} look="list" />
        </div>
      )}
    </div>
  );
}
