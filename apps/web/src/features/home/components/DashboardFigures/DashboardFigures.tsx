import type { DashboardSummary } from "@cic/contracts";
import { CalendarClock, ChartNoAxesColumn, PhoneOff, UserPlus, UsersRound } from "lucide-react";
import { StatCard } from "@/components/molecules/StatCard";
import { formatConversion } from "@/lib/conversion";

type Props = {
  /** Undefined selama pemuatan pertama. */
  summary: DashboardSummary | undefined;
  seesClients: boolean;
  seesFollowUps: boolean;
  seesConsultants: boolean;
};

const attention = (value: number) => (value > 0 ? "attention" : "neutral");

/** Kartu mengikuti izin pengguna. Yang tidak boleh dilihat tidak ada, bukan nol. */
export function DashboardFigures({ summary, seesClients, seesFollowUps, seesConsultants }: Props) {
  const loading = summary === undefined;
  const clients = summary?.clients;
  const followUps = clients?.followUps;
  const consultants = summary?.consultants;
  return (
    <div className="mb-4 grid-figures">
      {(loading ? seesClients : clients) && (
        <>
          <StatCard
            label="Klien baru minggu ini"
            value={clients?.newThisWeek ?? 0}
            to="/app/klien"
            icon={UserPlus}
            loading={loading}
          />
          <StatCard
            label="Konversi Lead ke Akad"
            value={clients ? formatConversion(clients.agreement) : ""}
            icon={ChartNoAxesColumn}
            loading={loading}
          />
        </>
      )}
      {(loading ? seesFollowUps : followUps) && (
        <>
          <StatCard
            label="Belum di-follow up (semua PIC)"
            value={followUps?.never ?? 0}
            to="/app/crm"
            icon={PhoneOff}
            tone={attention(followUps?.never ?? 0)}
            loading={loading}
          />
          <StatCard
            label="Follow up terlambat (semua PIC)"
            value={followUps?.overdue ?? 0}
            to="/app/crm"
            icon={CalendarClock}
            tone={attention(followUps?.overdue ?? 0)}
            loading={loading}
          />
        </>
      )}
      {(loading ? seesConsultants : consultants) && (
        <StatCard
          label={
            consultants
              ? `Konsultan bersedia, dari ${consultants.total.toLocaleString("id-ID")}`
              : "Konsultan bersedia"
          }
          value={consultants?.available ?? 0}
          to="/app/konsultan"
          icon={UsersRound}
          loading={loading}
        />
      )}
    </div>
  );
}
