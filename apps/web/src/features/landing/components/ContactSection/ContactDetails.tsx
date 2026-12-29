import { Globe, type LucideIcon, Mail, MapPin, Phone, Sparkle } from "lucide-react";
import type { LandingContact } from "../../landing.types";
import { IconTile } from "../IconTile";
import { SocialLinks } from "../SocialLinks";

function Row({
  icon,
  title,
  detail,
  href,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  href?: string;
}) {
  return (
    <li className="flex items-center gap-3">
      <IconTile icon={icon} size="sm" />
      <div className="min-w-0 leading-snug">
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-small wrap-anywhere text-ink-soft">
          {href ? (
            <a href={href} rel="noreferrer" className="hover:text-brand hover:underline">
              {detail}
            </a>
          ) : (
            detail
          )}
        </p>
      </div>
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
          <Row icon={Phone} title="WhatsApp" detail={whatsapp.number} href={whatsapp.href} />
        )}
        {email && <Row icon={Mail} title="Email" detail={email} href={`mailto:${email}`} />}
        {website && <Row icon={Globe} title="Website" detail={website.label} href={website.href} />}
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
