import type { SocialAccount, SocialPlatform } from "../../landing.types";
import { SocialIcon } from "./SocialIcon";

const platforms: Record<SocialPlatform, { name: string; url: string }> = {
  instagram: { name: "Instagram", url: "https://www.instagram.com/" },
  youtube: { name: "YouTube", url: "https://www.youtube.com/@" },
};

const looks = {
  /** Ikon dan nama akun, dua kolom di atas 420 px. Untuk kartu putih. */
  list: {
    list: "grid gap-x-3 min-[421px]:grid-cols-2",
    link: "gap-2 text-small text-ink hover:text-brand hover:underline desktop:min-h-8",
    icon: "size-4 text-brand",
  },
  /** Ikon saja, untuk footer gelap; nama akunnya tetap dibacakan. */
  icons: {
    list: "-ml-3 flex flex-wrap",
    link: "min-w-11 justify-center text-on-brand/75 hover:text-on-brand focus-visible:outline-on-brand",
    icon: "size-5.5",
  },
} as const;

/** Tautan akun media sosial resmi. Alamatnya disusun dari platform dan nama akun. */
export function SocialLinks({
  accounts,
  look,
}: {
  accounts: readonly SocialAccount[];
  look: keyof typeof looks;
}) {
  const style = looks[look];
  return (
    <ul aria-label="Media sosial" className={style.list}>
      {accounts.map(({ platform, handle }) => {
        const { name, url } = platforms[platform];
        return (
          <li key={platform}>
            <a
              href={`${url}${handle}`}
              rel="noreferrer"
              aria-label={`${name}: @${handle}`}
              className={`inline-flex min-h-11 items-center ${style.link}`}
            >
              <SocialIcon platform={platform} className={style.icon} />
              {look === "list" && `@${handle}`}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
