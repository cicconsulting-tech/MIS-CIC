import { ClipboardList, House, Laptop, LogOut, UserRound } from "lucide-react";
import { Suspense, useState } from "react";
import { NavLink, Outlet } from "react-router";
import { Brand } from "@/components/atoms/Brand";
import { Button } from "@/components/atoms/Button";
import { useCan, useLogout } from "@/session/session";
import { PortalFormHeader } from "./form-header";

export default function PortalLayout() {
  const can = useCan();
  const { logout, pending } = useLogout("/portal/masuk");
  const [formHeader, setFormHeader] = useState(false);
  const links = [
    { to: "/portal", label: "Beranda", icon: House },
    { to: "/portal/profil", label: "Profil", icon: UserRound },
    ...(can("portal.requests", "own")
      ? [{ to: "/portal/pengajuan", label: "Pengajuan", icon: ClipboardList }]
      : []),
    { to: "/portal/perangkat", label: "Perangkat masuk", icon: Laptop },
  ];
  const navigation = (
    <nav
      aria-label="Menu Member"
      className="flex min-w-0 gap-1 border-t border-line pt-1 sm:gap-3 desktop:border-t-0 desktop:pt-0"
    >
      {links.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            "flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-t-control border-b-2 px-1 py-2 text-center text-xs font-semibold leading-tight sm:flex-none sm:flex-row sm:gap-2 sm:px-4 sm:text-sm " +
            (isActive
              ? "border-accent bg-brand-soft text-brand-strong"
              : "border-transparent text-ink-soft hover:bg-canvas hover:text-brand")
          }
        >
          <Icon aria-hidden="true" className="size-4 shrink-0" />
          <span className="min-w-0 wrap-break-word">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-surface">
        <div
          className={`mx-auto min-w-0 px-4 sm:px-6 desktop:flex desktop:items-center desktop:gap-5 desktop:py-3 ${formHeader ? "max-w-5xl" : "max-w-page"}`}
        >
          <div className="flex min-w-0 items-center justify-between gap-3 py-3 desktop:contents">
            <Brand />
            <div className="flex shrink-0 items-center gap-2 desktop:order-last desktop:ml-auto">
              {formHeader && (
                <details className="relative">
                  <summary className="flex min-h-11 cursor-pointer items-center rounded-control border border-line px-3 text-sm font-medium">
                    Menu
                  </summary>
                  <div className="absolute right-0 z-20 mt-2 w-44 rounded-panel border border-line bg-surface p-2 shadow-float [&_nav]:grid [&_nav_a]:flex-row [&_nav_a]:justify-start [&_nav_a]:px-3 [&_nav_a]:text-sm">
                    {navigation}
                  </div>
                </details>
              )}
              <Button variant="secondary" onClick={logout} disabled={pending} className="shrink-0">
                <LogOut aria-hidden="true" className="size-4" />
                Keluar
              </Button>
            </div>
          </div>
          {!formHeader && navigation}
        </div>
      </header>
      <main
        className={`mx-auto min-w-0 px-4 py-5 sm:px-6 sm:py-8 ${formHeader ? "max-w-5xl" : "max-w-page"}`}
      >
        <Suspense
          fallback={
            <p
              role="status"
              className="rounded-panel border border-line bg-surface p-4 text-ink-soft"
            >
              Memuat halaman&hellip;
            </p>
          }
        >
          <PortalFormHeader value={setFormHeader}>
            <Outlet />
          </PortalFormHeader>
        </Suspense>
      </main>
    </div>
  );
}
