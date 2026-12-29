import { Brand } from "@/components/atoms/Brand";
import type {
  LandingContact,
  LandingContent,
  LandingLink,
  LandingSection,
} from "../../landing.types";
import { SocialLinks } from "../SocialLinks";
import { FooterContact } from "./FooterContact";

function LinkColumn({ title, links }: { title: string; links: readonly LandingLink[] }) {
  return (
    <nav aria-label={title}>
      <h2 className="font-sans text-base font-semibold text-on-brand">{title}</h2>
      <ul className="mt-2">
        {links.map((link) => (
          <li key={link.label}>
            <a
              href={link.href}
              className="inline-flex min-h-11 items-center text-on-brand/75 hover:text-on-brand hover:underline focus-visible:outline-on-brand desktop:min-h-8"
            >
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Footer gelap: merek, tautan ke bagian halaman, pintu masuk, dan kontak resmi. */
export function LandingFooter({
  about,
  portal,
  contact,
  sections,
}: LandingContent["footer"] & {
  contact: LandingContact;
  sections: readonly LandingSection[];
}) {
  return (
    <footer className="bg-ink text-on-brand">
      <div className="container-landing pt-12 pb-6">
        <div className="grid gap-8 min-[561px]:grid-cols-2 desktop:grid-cols-[minmax(0,1.5fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.4fr)]">
          <div>
            <Brand tone="light" />
            <p className="mt-4 max-w-80 text-on-brand/75">{about}</p>
            {contact.socials && (
              <div className="mt-3">
                <SocialLinks accounts={contact.socials} look="icons" />
              </div>
            )}
          </div>
          <LinkColumn
            title="Tautan cepat"
            links={sections.map(({ id, label }) => ({ label, href: `#${id}` }))}
          />
          <LinkColumn title="Portal" links={portal} />
          <FooterContact contact={contact} />
        </div>
        <p className="mt-10 border-t border-on-brand/15 pt-6 text-center text-small text-on-brand/75">
          © {new Date().getFullYear()} CORe ISEC Consulting
        </p>
      </div>
    </footer>
  );
}
