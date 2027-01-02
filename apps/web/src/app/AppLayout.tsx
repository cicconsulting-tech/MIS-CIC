import { lazy, Suspense } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { Brand } from "@/components/atoms/Brand";
import { LoadingSkeleton } from "@/components/atoms/Skeleton";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { AccountMenu } from "@/components/organisms/AccountMenu";
import { DashboardLayout } from "@/components/templates/DashboardLayout";
import { WhatsNew } from "@/features/whats-new";
import { ApiError } from "@/lib/api-client";
import { useCan, useLogout, useMe } from "@/session/session";
import { AccountBoundary } from "./AccountBoundary";
import { MainNav } from "./MainNav";
import { findCurrent, type NavigationItem, useNavigation } from "./navigation";
import { SidebarLogout } from "./SidebarLogout";

const AvailabilitySwitch = lazy(
  () => import("../features/consultants/own-profile/AvailabilitySwitch"),
);

/**
 * Proses keluar dipegang komponen kecil ini dan `SidebarLogout`, bukan `AppLayout`. Bila dipegang `AppLayout`,
 * perubahan status keluar membuat `AppLayout` dirender ulang setelah cache dikosongkan, sehingga
 * `/me` diminta lagi sebelum pindah ke halaman masuk.
 */
function Account({ name, roles }: { name: string; roles: readonly string[] }) {
  const { logout, pending, problem } = useLogout();
  return (
    <AccountMenu
      devicesHref="/app/perangkat"
      name={name}
      roles={roles}
      onLogout={logout}
      pending={pending}
      problem={problem}
    />
  );
}

/** Kelompok dan nama menu yang sedang dibuka. Menu aktifnya sendiri sudah disebut `aria-current`. */
function PageLocation({ items }: { items: readonly NavigationItem[] }) {
  const current = findCurrent(items, useLocation().pathname);
  if (!current) return null;
  return (
    <p aria-hidden="true" className="truncate text-sm text-ink-soft">
      {current.group && `${current.group} / `}
      <span className="font-medium text-ink">{current.label}</span>
    </p>
  );
}

/** Kira-kira sebentuk halaman daftar: judul, lalu tabel. */
function PageSkeleton() {
  return (
    <>
      <div aria-hidden="true" className="mb-6 space-y-3">
        <div className="h-8 w-56 rounded-md bg-line motion-safe:animate-pulse" />
        <div className="h-4 w-80 max-w-full rounded-md bg-line motion-safe:animate-pulse" />
      </div>
      <LoadingSkeleton label="Memuat halaman…" variant="table" rows={6} />
    </>
  );
}

export function AppLayout() {
  return (
    <AccountBoundary>
      <Layout />
    </AccountBoundary>
  );
}

/** Mengisi `DashboardLayout` dengan data pengguna, menu sesuai izin, dan proses keluar. */
function Layout() {
  const me = useMe();
  const items = useNavigation();
  const can = useCan();

  if (me.isPending) {
    return (
      <div className="grid min-h-dvh place-content-center justify-items-center gap-3 text-ink-soft">
        <Brand variant="mark" />
        <p role="status">Memuat…</p>
      </div>
    );
  }
  if (me.isError) {
    if (me.error instanceof ApiError && me.error.status === 401) {
      return <Navigate to="/app/masuk" replace />;
    }
    return (
      <main className="p-6">
        <ErrorNotice error={me.error} onRetry={() => me.refetch()} />
      </main>
    );
  }

  return (
    <DashboardLayout
      brand={<Brand />}
      compactBrand={<Brand variant="mark" />}
      navigation={<MainNav items={items} />}
      sidebarFooter={<SidebarLogout />}
      location={<PageLocation items={items} />}
      account={
        <div className="flex items-center gap-2.5">
          {can("consultants.manage", "own") && (
            <Suspense fallback={null}>
              <AvailabilitySwitch />
            </Suspense>
          )}
          <WhatsNew accountId={me.data.id} can={can} />
          <Account name={me.data.name} roles={me.data.roles} />
        </div>
      }
    >
      <Suspense fallback={<PageSkeleton />}>
        <Outlet />
      </Suspense>
    </DashboardLayout>
  );
}
