import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { PageHeader } from "@/components/molecules/PageHeader";
import { formatDay } from "@/lib/calendar-day";
import { useCan, useMe } from "@/session/session";
import { useDashboardSummary } from "./api";
import { ClientJourney } from "./components/ClientJourney";
import { DashboardFigures } from "./components/DashboardFigures";
import { ExpertiseDonut } from "./components/ExpertiseDonut";
import { MyFollowUps } from "./components/MyFollowUps";
import { QuickActions } from "./components/QuickActions";
import { UpcomingAgenda } from "./components/UpcomingAgenda";

/** Ringkasan hanya untuk Tim Pusat. Peran lain, misalnya Konsultan, mendapat aksi cepatnya saja. */
export default function HomePage() {
  const { data: me } = useMe();
  const can = useCan();
  return (
    <>
      <PageHeader
        title={`Selamat datang, ${me?.name ?? ""}`}
        description="Pilih menu untuk mulai bekerja. Isi halaman ini mengikuti peran Anda."
      />
      <div className="flex flex-col gap-4">
        <QuickActions />
        {can("clients.read", "all") && (
          <CentralSummary
            seesFollowUps={can("clients.notes.read", "all")}
            seesConsultants={can("consultants.read", "all")}
          />
        )}
      </div>
    </>
  );
}

type Props = { seesFollowUps: boolean; seesConsultants: boolean };

/**
 * Izinnya diterima dari luar, bukan dibaca lewat `useCan`: kunci izin berubah saat cache dikosongkan,
 * dan komponen yang memakai keduanya meminta `/me` lagi sesudah pengguna keluar.
 */
function CentralSummary({ seesFollowUps, seesConsultants }: Props) {
  const { data, error, isError, isPending, refetch } = useDashboardSummary();
  if (isError) return <ErrorNotice error={error} onRetry={() => refetch()} />;
  // Sesudah dimuat, isinya mengikuti jawaban server. Izin hanya menentukan kerangka saat memuat.
  const showsClients = isPending || data.clients !== undefined;
  const showsConsultants = isPending ? seesConsultants : data.consultants !== undefined;
  const showsAgenda = isPending ? seesFollowUps : data.agenda !== undefined;
  const showsFollowUps = isPending ? seesFollowUps : data.clients?.followUps !== undefined;
  return (
    <div>
      <p className="mb-3 text-small text-ink-soft">
        {data ? `Ringkasan per ${formatDay(data.today)}` : "Memuat ringkasan…"}
      </p>
      <DashboardFigures
        summary={data}
        seesFollowUps={seesFollowUps}
        seesConsultants={seesConsultants}
      />
      <div className="flex flex-col gap-4">
        {(showsAgenda || showsFollowUps) && (
          <div className="grid items-start gap-4 wide:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            {showsAgenda && <UpcomingAgenda agenda={data?.agenda} today={data?.today} />}
            {showsFollowUps && <MyFollowUps mine={data?.clients?.followUps?.mine} />}
          </div>
        )}
        <div className="grid items-start gap-4 wide:auto-cols-fr wide:grid-flow-col">
          {showsClients && <ClientJourney stages={data?.clients?.stages} />}
          {showsConsultants && <ExpertiseDonut expertise={data?.consultants?.expertise} />}
        </div>
      </div>
    </div>
  );
}
