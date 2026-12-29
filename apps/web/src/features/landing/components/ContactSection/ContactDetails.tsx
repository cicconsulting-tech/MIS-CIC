import type { ContactDetail } from "../../landing.types";
import { IconTile } from "../IconTile";

/** Kartu putih berisi kontak resmi. Hanya digambar bila kontaknya sudah disetujui. */
export function ContactDetails({ details }: { details: readonly ContactDetail[] }) {
  return (
    <dl className="m-0 space-y-4 rounded-panel bg-surface p-5 text-ink max-[480px]:p-4 shadow-panel">
      {details.map((detail) => (
        <div key={detail.term} className="flex items-center gap-3.5 max-[480px]:gap-3">
          <IconTile icon={detail.icon} />
          <div className="min-w-0">
            <dt className="font-semibold">{detail.term}</dt>
            <dd className="m-0 text-sm wrap-anywhere text-ink-soft max-[480px]:text-small">
              {detail.value}
            </dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
