import {
  currentConsultationForm,
  type OwnRequests,
  type PortalStep,
  type RequestStatus,
} from "@cic/contracts";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/atoms/Button";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { PageHeader } from "@/components/molecules/PageHeader";
import { useAuthorizationKey } from "@/session/private-data";
import { ConsultationForm } from "./ConsultationForm";
import { useMemberProfile } from "./member-profile-api";
import { useMemberRequests } from "./member-requests-api";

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
      <PageHeader title="Pengajuan konsultasi" />
      {authorization && <MemberRequests key={authorization} />}
    </>
  );
}

function MemberRequests() {
  const requests = useMemberRequests();
  const profile = useMemberProfile();
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const form = currentConsultationForm();
  const data = requests.data;
  const available = data && data.programs.length > 0 && form && data.formVersion === form.version;

  return (
    <div className="mt-4 grid max-w-2xl gap-6">
      {saved && <p role="status">Pengajuan berhasil dikirim.</p>}
      {requests.isPending && <p role="status">Memuat pengajuan…</p>}
      {requests.isError && (
        <ErrorNotice error={requests.error} onRetry={() => requests.refetch()} />
      )}
      {profile.isPending && <p role="status">Memuat profil…</p>}
      {profile.isError && <ErrorNotice error={profile.error} onRetry={() => profile.refetch()} />}
      {profile.data && !profile.data.complete && (
        <p>
          Lengkapi profil dasar untuk mengajukan layanan.{" "}
          <Link to="/portal/profil" className="text-brand underline">
            Buka profil
          </Link>
        </p>
      )}
      {data && profile.data?.complete && !available && (
        <p>Formulir pengajuan belum tersedia. Coba lagi nanti.</p>
      )}
      {available && profile.data?.complete && !open && (
        <div>
          <Button
            onClick={() => {
              setSaved(false);
              setOpen(true);
            }}
          >
            Buat pengajuan
          </Button>
        </div>
      )}
      {available && profile.data?.complete && open && (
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
    <section className="grid gap-3" aria-labelledby="request-history">
      <h2 id="request-history" className="font-display text-xl font-semibold">
        Riwayat pengajuan
      </h2>
      {data.step && <p>Tahap saat ini: {stages[data.step]}</p>}
      {data.requests.length === 0 ? (
        <p>Belum ada pengajuan.</p>
      ) : (
        <ul className="grid gap-3">
          {data.requests.map((request) => (
            <li key={request.id} className="rounded-panel border border-line bg-surface p-4">
              <h3 className="font-semibold">{request.programName}</h3>
              <p>{statuses[request.status]}</p>
              <time dateTime={request.createdAt}>{date.format(new Date(request.createdAt))}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
