import type { SocialAccount, SocialPlatform } from "../../landing.types";
import { SocialIcon } from "./SocialIcon";

const platforms: Record<SocialPlatform, { name: string; url: string }> = {
  instagram: { name: "Instagram", url: "https://www.instagram.com/" },
  youtube: { name: "YouTube", url: "https://www.youtube.com/@" },
};

const looks = {
  /**
   * Ikon dan nama akun, untuk kartu putih. Dua kolom sama lebar hanya bila ruang di kartunya cukup:
   * setiap butir meminta hampir separuh lebar tetapi tidak pernah lebih sempit daripada isinya, jadi
   * yang tidak muat turun ke baris baru. Sengaja tanpa breakpoint, karena lebar layar tidak sama
   * dengan lebar kartu (scrollbar, jarak sisi) dan panjang nama akun bisa berubah.
   */
  list: {
    list: "flex flex-wrap gap-x-3",
    item: "min-w-fit grow basis-[calc(50%-0.5rem)]",
    link: "gap-2 text-small text-ink hover:text-brand hover:underline desktop:min-h-8",
    icon: "size-4 text-brand",
  },
  /** Ikon saja, untuk footer gelap; nama akunnya tetap dibacakan. */
  icons: {
    list: "-ml-3 flex flex-wrap",
    item: "",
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
          <li key={platform} className={style.item}>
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
