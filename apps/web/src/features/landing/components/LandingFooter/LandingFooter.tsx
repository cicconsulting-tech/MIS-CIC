import { Brand } from "@/components/atoms/Brand";
import type { LandingContent, LandingLink, LandingSection } from "../../landing.types";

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

/** Footer gelap: merek, tautan ke bagian halaman, dan pintu masuk yang sudah ada. */
export function LandingFooter({
  about,
  portal,
  sections,
}: LandingContent["footer"] & { sections: readonly LandingSection[] }) {
  return (
    <footer className="bg-ink text-on-brand">
      <div className="container-landing pt-12 pb-6">
        <div className="grid gap-8 min-[561px]:grid-cols-2 desktop:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="min-[561px]:max-desktop:col-span-2">
            <Brand tone="light" />
            <p className="mt-4 max-w-80 text-on-brand/75">{about}</p>
          </div>
          <LinkColumn
            title="Tautan cepat"
            links={sections.map(({ id, label }) => ({ label, href: `#${id}` }))}
          />
          <LinkColumn title="Portal" links={portal} />
        </div>
        <p className="mt-10 border-t border-on-brand/15 pt-6 text-center text-small text-on-brand/75">
          © {new Date().getFullYear()} CORe ISEC Consulting
        </p>
      </div>
    </footer>
  );
}
