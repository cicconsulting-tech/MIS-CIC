import { ArrowRight, ClipboardList, MessageCircle, UserRound } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/atoms/Button";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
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
      <section
        aria-labelledby="portal-title"
        className="grid min-w-0 gap-5 rounded-panel bg-brand-strong p-5 text-on-brand shadow-panel sm:p-8"
      >
        <div className="grid gap-2">
          <h1 id="portal-title" className="font-display text-2xl font-bold sm:text-3xl">
            Portal Member
          </h1>
          <p className="max-w-prose text-sm leading-relaxed text-on-brand/85 sm:text-base">
            Kelola profil dan pengajuan layanan Anda di satu tempat.
          </p>
        </div>
        {profile.isPending && (
          <p role="status" className="text-sm text-on-brand/85">
            Memuat profil…
          </p>
        )}
        {data && !data.complete && (
          <div className="grid gap-2">
            <p className="text-sm leading-relaxed">
              Lengkapi profil dasar untuk mulai mengajukan layanan.
            </p>
            <Link
              to="/portal/profil"
              className="inline-flex min-h-11 w-fit items-center gap-2 rounded-control bg-surface px-4 text-sm font-semibold text-brand-strong"
            >
              <UserRound className="size-4" aria-hidden="true" /> Lengkapi profil
            </Link>
          </div>
        )}
        {canRequest && requests.isSuccess && availableConsultationForm(requests.data) && (
          <Button
            variant="secondary"
            className="w-full sm:w-fit"
            onClick={() => navigate("/portal/pengajuan")}
          >
            Ajukan konsultasi <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        )}
      </section>
      {profile.isError && (
        <div className="mt-4">
          <ErrorNotice error={profile.error} onRetry={() => profile.refetch()} />
        </div>
      )}
      {requests.isError && (
        <div className="mt-4">
          <ErrorNotice error={requests.error} onRetry={() => requests.refetch()} />
        </div>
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
      </section>
    </>
  );
}
