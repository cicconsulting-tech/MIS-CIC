import { Link } from "react-router";
import { PageHeader } from "@/components/molecules/PageHeader";
import { useMemberProfile } from "./member-profile-api";

export default function MemberHome() {
  const { data } = useMemberProfile();
  return (
    <>
      <PageHeader title="Portal Member" />
      {data && !data.complete && (
        <p className="mt-4 rounded-panel border border-line bg-surface p-4">
          Lengkapi profil dasar untuk mulai mengajukan layanan.{" "}
          <Link
            to="/portal/profil"
            className="inline-flex min-h-11 items-center text-brand underline"
          >
            Lengkapi profil
          </Link>
        </p>
      )}
      <section aria-labelledby="layanan-member" className="mt-6">
        <h2 id="layanan-member" className="font-display text-xl font-semibold">
          Informasi layanan
        </h2>
        <dl className="mt-4 grid gap-3">
          <div>
            <dt className="font-medium">Konsultasi</dt>
            <dd>Diskusikan kebutuhan bisnis Anda dengan tim CIC.</dd>
          </div>
          <div>
            <dt className="font-medium">Pra-Assessment</dt>
            <dd>Kenali kondisi awal dan kebutuhan pendampingan bisnis Anda.</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
