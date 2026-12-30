import type { OwnRequests, PortalStep, RequestStatus } from "@cic/contracts";
import { ClipboardList } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { StatusBadge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { EmptyState } from "@/components/molecules/EmptyState";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { PageHeader } from "@/components/molecules/PageHeader";
import { useAuthorizationKey } from "@/session/private-data";
import { ConsultationForm } from "./ConsultationForm";
import { useMemberProfile } from "./member-profile-api";
import { availableConsultationForm, useMemberRequests } from "./member-requests-api";

const stages: Record<PortalStep, string> = {
  request: "Pengajuan",
  follow_up: "Tindak lanjut",
  initial_consultation: "Konsultasi awal",
  assessment: "Assessment",
  result_presentation: "Presentasi hasil",
  agreement: "Akad proyek",
  engagement: "Pendampingan",
  extended_engagement: "Pendampingan lanjutan",
  completed: "Selesai",
};

const statuses: Record<RequestStatus, string> = {
  submitted: "Terkirim",
  in_review: "Dalam peninjauan",
  scheduled: "Terjadwal",
  closed: "Selesai",
  cancelled: "Dibatalkan",
};

const date = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" });

export default function MemberRequestsPage() {
  const authorization = useAuthorizationKey();
  return (
    <>
      <PageHeader
        title="Pengajuan konsultasi"
        description="Buat pengajuan dan pantau status layanan Anda."
      />
      {authorization && <MemberRequests key={authorization} />}
    </>
  );
}

function MemberRequests() {
  const requests = useMemberRequests();
  const profile = useMemberProfile();
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const data = requests.data;
  const form = availableConsultationForm(data);

  return (
    <div className={open ? "mt-4 grid min-w-0 gap-6" : "mt-4 grid min-w-0 max-w-2xl gap-6"}>
      {saved && (
        <p
          role="status"
          className="rounded-control border border-line bg-brand-soft p-3 font-medium text-success"
        >
          Pengajuan berhasil dikirim.
        </p>
      )}
      {requests.isPending && <p role="status">Memuat pengajuan…</p>}
      {requests.isError && (
        <ErrorNotice error={requests.error} onRetry={() => requests.refetch()} />
      )}
      {profile.isPending && <p role="status">Memuat profil…</p>}
      {profile.isError && <ErrorNotice error={profile.error} onRetry={() => profile.refetch()} />}
      {profile.data && !profile.data.complete && (
        <p className="rounded-panel border border-line bg-accent-soft p-4 text-sm text-accent-ink">
          Lengkapi profil dasar untuk mengajukan layanan.{" "}
          <Link
            to="/portal/profil"
            className="flex min-h-11 w-fit items-center font-semibold text-brand underline"
          >
            Buka profil
          </Link>
        </p>
      )}
      {data && profile.data?.complete && !form && (
        <EmptyState title="Formulir pengajuan belum tersedia." description="Coba lagi nanti." />
      )}
      {form && profile.data?.complete && !open && (
        <div>
          <Button
            className="w-full sm:w-auto"
            onClick={() => {
              setSaved(false);
              setOpen(true);
            }}
          >
            Buat pengajuan
          </Button>
        </div>
      )}
      {form && data && profile.data?.complete && open && (
        <ConsultationForm
          key={form.version}
          form={form}
          profile={profile.data}
          programs={data.programs}
          onCancel={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            setSaved(true);
          }}
        />
      )}
      {data && <RequestHistory data={data} />}
    </div>
  );
}

function RequestHistory({ data }: { data: OwnRequests }) {
  return (
    <section className="grid max-w-2xl gap-3" aria-labelledby="request-history">
      <h2 id="request-history" className="font-display text-xl font-semibold">
        Riwayat pengajuan
      </h2>
      {data.step && (
        <p className="rounded-control border border-line bg-brand-soft p-3 text-sm">
          Tahap saat ini: {stages[data.step]}
        </p>
      )}
      {data.requests.length === 0 ? (
        <EmptyState title="Belum ada pengajuan." icon={ClipboardList} />
      ) : (
        <ul className="grid gap-3">
          {data.requests.map((request) => (
            <li
              key={request.id}
              className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2 rounded-panel border border-line bg-surface p-4 max-sm:grid-cols-1"
            >
              <h3 className="wrap-anywhere font-semibold">{request.programName}</h3>
              <div>
                <StatusBadge tone={request.status === "in_review" ? "attention" : "neutral"}>
                  {statuses[request.status]}
                </StatusBadge>
              </div>
              <time className="text-sm text-ink-soft" dateTime={request.createdAt}>
                {date.format(new Date(request.createdAt))}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
