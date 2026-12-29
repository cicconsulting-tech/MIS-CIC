import { Suspense } from "react";
import { Link, Outlet } from "react-router";
import { Brand } from "@/components/atoms/Brand";
import { Button } from "@/components/atoms/Button";
import { useCan, useLogout } from "@/session/session";

export default function PortalLayout() {
  const can = useCan();
  const { logout, pending } = useLogout("/portal/masuk");
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-4 px-4 py-3">
          <Brand />
          <nav aria-label="Menu Member" className="flex flex-wrap items-center gap-4">
            <Link to="/portal" className="text-brand underline">
              Beranda
            </Link>
            <Link
              to="/portal/profil"
              className="inline-flex min-h-11 items-center text-brand underline"
            >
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
        </div>
      </header>
      <main className="mx-auto max-w-page px-4 py-6">
        <Suspense fallback={<p role="status">Memuat halaman&hellip;</p>}>
          <Outlet />
        </Suspense>
      </main>
    </>
  );
}
