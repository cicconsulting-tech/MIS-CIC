import { LogOut } from "lucide-react";
import { useLogout } from "@/session/session";
import { SIDEBAR_ITEM } from "./MainNav";

/** Tombol Keluar di bagian bawah menu samping desktop. Di HP, Keluar ada di menu akun. */
export function SidebarLogout() {
  const { logout, pending } = useLogout();
  return (
    <button
      type="button"
      className={`flex w-full cursor-pointer items-center text-left font-medium text-ink-soft hover:bg-canvas hover:text-danger-strong disabled:cursor-not-allowed disabled:opacity-60 ${SIDEBAR_ITEM}`}
      disabled={pending}
      aria-busy={pending || undefined}
      onClick={logout}
    >
      <LogOut aria-hidden="true" className="size-4.5 shrink-0" />
      Keluar
    </button>
  );
}
