import type { LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router";

export type LoginTab = { to: string; label: string; icon: LucideIcon };

type Props = {
  /** Dibaca pembaca layar, misalnya "Jenis akun". */
  label: string;
  tabs: readonly LoginTab[];
  /** Alamat tab yang sedang dibuka. */
  active: string;
  /** Benar bila halaman ini dibuka lewat tab, supaya fokus papan ketik tidak hilang. */
  focusActive?: boolean;
};

/**
 * Tampil seperti tab, tetapi setiap pilihan adalah link ke halamannya sendiri. Karena itu Back,
 * Forward, muat ulang, dan membuka di tab baru bekerja seperti link biasa.
 */
export function LoginTabs({ label, tabs, active, focusActive = false }: Props) {
  const current = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (focusActive) current.current?.focus({ preventScroll: true });
  }, [focusActive]);
  return (
    <nav aria-label={label} className="grid grid-cols-2 gap-1 rounded-card bg-line p-1">
      {tabs.map(({ to, label: name, icon: Icon }) => {
        const isActive = to === active;
        return (
          <Link
            key={to}
            to={to}
            state={{ fromTab: true }}
            {...(isActive && { ref: current, "aria-current": "page" })}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-control px-2 text-center text-sm leading-tight font-medium desktop:text-base ${
              isActive ? "bg-surface text-ink shadow-sm" : "text-ink/70 hover:text-ink"
            }`}
          >
            <Icon size={20} aria-hidden="true" className="shrink-0 max-[360px]:hidden" />
            {name}
          </Link>
        );
      })}
    </nav>
  );
}
