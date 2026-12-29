import { Suspense, useState } from "react";
import { Link, Outlet } from "react-router";
import { Brand } from "@/components/atoms/Brand";
import { Button } from "@/components/atoms/Button";
import { useCan, useLogout } from "@/session/session";
import { PortalFormHeader } from "./form-header";

export default function PortalLayout() {
  const can = useCan();
  const { logout, pending } = useLogout("/portal/masuk");
  const [formHeader, setFormHeader] = useState(false);
  const navigation = (
    <nav
      aria-label="Menu Member"
      className={formHeader ? "grid gap-2" : "flex flex-wrap items-center gap-4"}
    >
      <Link to="/portal" className="text-brand underline">
        Beranda
      </Link>
      <Link to="/portal/profil" className="inline-flex min-h-11 items-center text-brand underline">
        Profil
      </Link>
      {can("portal.requests", "own") && (
        <Link
          to="/portal/pengajuan"
          className="inline-flex min-h-11 items-center text-brand underline"
        >
          Pengajuan
        </Link>
      )}
      <Link to="/portal/perangkat" className="text-brand underline">
        Perangkat masuk
      </Link>
      <Button variant="secondary" onClick={logout} disabled={pending}>
        Keluar
      </Button>
    </nav>
  );
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div
          className={`mx-auto flex flex-wrap items-center justify-between gap-4 px-4 py-3 ${formHeader ? "max-w-5xl" : "max-w-page"}`}
        >
          <Brand />
          {formHeader ? (
            <details className="relative">
              <summary className="min-h-11 cursor-pointer rounded-control border border-line px-3 py-2.5 text-sm font-medium text-brand-strong">
                Menu
              </summary>
              <div className="absolute right-0 z-20 mt-2 w-44 rounded-panel border border-line bg-surface p-3 shadow-float">
                {navigation}
              </div>
            </details>
          ) : (
            navigation
          )}
        </div>
      </header>
      <main className={`mx-auto px-4 py-6 ${formHeader ? "max-w-5xl" : "max-w-page"}`}>
        <Suspense fallback={<p role="status">Memuat halaman&hellip;</p>}>
          <PortalFormHeader value={setFormHeader}>
            <Outlet />
          </PortalFormHeader>
        </Suspense>
      </main>
    </>
  );
}
