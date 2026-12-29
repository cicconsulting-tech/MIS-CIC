import { Globe, type LucideIcon, Mail, MapPin, Phone } from "lucide-react";
import type { ReactNode } from "react";
import type { LandingContact } from "../../landing.types";

const linkClass = "hover:text-on-brand hover:underline focus-visible:outline-on-brand";

function Line({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 py-1.5 wrap-anywhere max-desktop:py-2.5">
      <Icon aria-hidden="true" className="mt-0.5 size-4.5 shrink-0" strokeWidth={1.75} />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** Kolom kontak di footer, dari data yang sama dengan bagian Kontak. */
export function FooterContact({ contact }: { contact: LandingContact }) {
  const { whatsapp, email, website, address } = contact;
  return (
    <div>
      <h2 className="font-sans text-base font-semibold text-on-brand">Kontak resmi</h2>
      <ul className="mt-2 text-on-brand/75">
        {address && (
          <Line icon={MapPin}>
            {address.place}, {address.area}
          </Line>
        )}
        {whatsapp && (
          <Line icon={Phone}>
            <a href={whatsapp.href} rel="noreferrer" className={linkClass}>
              {whatsapp.number}
            </a>
          </Line>
        )}
        {email && (
          <Line icon={Mail}>
            <a href={`mailto:${email}`} className={linkClass}>
              {email}
            </a>
          </Line>
        )}
        {website && (
          <Line icon={Globe}>
            <a href={website.href} className={linkClass}>
              {website.label}
            </a>
          </Line>
        )}
      </ul>
    </div>
  );
}
