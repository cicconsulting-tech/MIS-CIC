import type { Permission, Scope } from "@cic/contracts";
import {
  Activity,
  Building2,
  History,
  ListChecks,
  type LucideIcon,
  SquareKanban,
  UserRound,
  Users,
  UsersRound,
} from "lucide-react";
import { Link } from "react-router";
import { Panel } from "@/components/molecules/Panel";
import { useCan } from "@/session/session";

type QuickAction = {
  to: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission;
  scope?: Scope;
};

/** Izinnya harus sama dengan menu ke halaman itu; dijaga home.test.tsx. */
export const quickActions: QuickAction[] = [
  {
    to: "/app/crm",
    label: "Buka papan CRM",
    icon: SquareKanban,
    permission: "clients.read",
    scope: "all",
  },
  {
    to: "/app/klien",
    label: "Cari klien",
    icon: Building2,
    permission: "clients.read",
    scope: "all",
  },
  {
    to: "/app/konsultan",
    label: "Cari konsultan",
    icon: UsersRound,
    permission: "consultants.read",
    scope: "all",
  },
  {
    to: "/app/profil",
    label: "Perbarui profil saya",
    icon: UserRound,
    permission: "consultants.manage",
    scope: "own",
  },
  { to: "/app/pengguna", label: "Kelola pengguna", icon: Users, permission: "users.manage" },
  {
    to: "/app/kategori",
    label: "Atur kategori",
    icon: ListChecks,
    permission: "master-data.manage",
  },
  {
    to: "/app/riwayat-aktivitas",
    label: "Lihat riwayat aktivitas",
    icon: History,
    permission: "audit-logs.read",
  },
  { to: "/app/status", label: "Periksa status sistem", icon: Activity },
];

export function QuickActions() {
  const can = useCan();
  return (
    <Panel title="Aksi cepat">
      <ul className="flex flex-wrap gap-2">
        {quickActions
          .filter(({ permission, scope }) => !permission || can(permission, scope))
          .map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong bg-surface px-3 text-sm font-medium hover:border-ink hover:bg-canvas"
              >
                <Icon aria-hidden="true" className="size-4 text-brand" />
                {label}
              </Link>
            </li>
          ))}
      </ul>
    </Panel>
  );
}
