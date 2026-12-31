import { ClipboardList, MessageCircle, UserRound } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/atoms/Button";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { PageHeader } from "@/components/molecules/PageHeader";
import { useAccountNavigate } from "@/session/private-data";
import { useCan } from "@/session/session";
import { useMemberProfile } from "./member-profile-api";
import { availableConsultationForm, useMemberRequests } from "./member-requests-api";

export default function MemberHome() {
  const profile = useMemberProfile();
  const { data } = profile;
  const canRequest = useCan()("portal.requests", "own");
  const requests = useMemberRequests(canRequest);
  const navigate = useAccountNavigate();
  return (
    <>
      <div className="rounded-panel border border-line bg-surface p-4 sm:p-6">
        <PageHeader
          title="Portal Member"
          description="Kelola profil dan pengajuan layanan Anda di satu tempat."
        />
      </div>
      {profile.isError && (
        <div className="mt-4">
          <ErrorNotice error={profile.error} onRetry={() => profile.refetch()} />
        </div>
      )}
      {data && !data.complete && (
        <p className="mt-4 rounded-panel border border-line bg-accent-soft p-4 text-sm leading-relaxed text-accent-ink">
          Lengkapi profil dasar untuk mulai mengajukan layanan.{" "}
          <Link
            to="/portal/profil"
            className="flex min-h-11 w-fit items-center gap-2 font-semibold text-brand underline"
          >
            <UserRound className="size-4" aria-hidden="true" /> Lengkapi profil
          </Link>
        </p>
      )}
      <section aria-labelledby="layanan-member" className="mt-6">
        <h2 id="layanan-member" className="font-display text-xl font-semibold">
          Informasi layanan
        </h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5 rounded-panel border border-line bg-surface p-4 sm:p-5">
            <dt className="flex items-center gap-2 font-semibold text-brand-strong">
              <MessageCircle aria-hidden="true" className="size-5" /> Konsultasi
            </dt>
            <dd className="text-sm leading-relaxed text-ink-soft">
              Diskusikan kebutuhan bisnis Anda dengan tim CIC.
            </dd>
          </div>
          <div className="grid gap-1.5 rounded-panel border border-line bg-surface p-4 sm:p-5">
            <dt className="flex items-center gap-2 font-semibold text-brand-strong">
              <ClipboardList aria-hidden="true" className="size-5" /> Pra-Assessment
            </dt>
            <dd className="text-sm leading-relaxed text-ink-soft">
              Kenali kondisi awal dan kebutuhan pendampingan bisnis Anda.
            </dd>
          </div>
        </dl>
        {canRequest && requests.isSuccess && availableConsultationForm(requests.data) && (
          <Button className="mt-4 w-full sm:w-auto" onClick={() => navigate("/portal/pengajuan")}>
            Ajukan konsultasi
          </Button>
        )}
      </section>
    </>
  );
}
