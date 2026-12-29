import type { LandingPartner } from "../../landing.types";

/** Pita mitra di bawah hero. Hanya digambar bila ada mitra yang disetujui untuk ditampilkan. */
export function TrustedPartners({
  title,
  items,
}: {
  title: string;
  items: readonly LandingPartner[];
}) {
  return (
    <section aria-labelledby="mitra-title" className="border-y border-line bg-surface py-9">
      <div className="container-landing">
        <h2
          id="mitra-title"
          className="text-center font-sans text-small font-medium tracking-[0.06em] text-ink-soft uppercase"
        >
          {title}
        </h2>
        <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-5 max-desktop:text-sm desktop:gap-x-12">
          {items.map(({ name, icon: Icon }) => (
            <li key={name} className="flex items-center gap-3 font-semibold text-ink-soft">
              <Icon aria-hidden="true" className="size-7 desktop:size-8" strokeWidth={1.5} />
              {name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
