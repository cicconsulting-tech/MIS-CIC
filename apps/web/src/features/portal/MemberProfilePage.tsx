import { type MemberProfileData, updateMemberProfileSchema } from "@cic/contracts";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { PageHeader } from "@/components/molecules/PageHeader";
import { useAuthorizationKey } from "@/session/private-data";
import { useMemberProfile, useMemberRegions, useSaveMemberProfile } from "./member-profile-api";

const control = "min-h-11 rounded-control border border-line-strong bg-surface px-3 py-2 text-base";

export default function MemberProfilePage() {
  const authorization = useAuthorizationKey();
  const profile = useMemberProfile();
  return (
    <>
      <PageHeader
        title="Profil Member"
        description="Lengkapi profil dasar untuk mengajukan konsultasi atau Pra-Assessment."
      />
      {profile.isPending && <p role="status">Memuat profil…</p>}
      {profile.isError && <ErrorNotice error={profile.error} onRetry={() => profile.refetch()} />}
      {profile.isSuccess && (
        <ProfileForm key={`${authorization}:${profile.data.version}`} profile={profile.data} />
      )}
    </>
  );
}

function ProfileForm({ profile }: { profile: MemberProfileData }) {
  const [province, setProvince] = useState(profile.provinceCode ?? "");
  const [city, setCity] = useState(profile.cityCode ?? "");
  const [invalid, setInvalid] = useState("");
  const { provinces, cities } = useMemberRegions(province);
  const save = useSaveMemberProfile();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const field = (name: string) => String(fields.get(name) ?? "").trim();
    const businessName = field("businessName") || null;
    const businessAddress = field("businessAddress") || null;
    const result = updateMemberProfileSchema.safeParse({
      name: field("name"),
      phoneE164: field("phoneE164"),
      provinceCode: province,
      cityCode: city,
      districtName: field("districtName") || null,
      businessName:
        businessName === (profile.businessName?.trim() || null) ? undefined : businessName,
      businessAddress:
        businessAddress === (profile.businessAddress?.trim() || null) ? undefined : businessAddress,
      version: profile.version,
    });
    if (!result.success) {
      setInvalid(result.error.issues[0]?.message ?? "Periksa kembali isian profil.");
      return;
    }
    setInvalid("");
    save.mutate(result.data);
  }

  return (
    <form
      onSubmit={submit}
      className="mt-4 grid max-w-lg gap-4 rounded-panel border border-line bg-surface p-4 sm:p-6"
    >
      <p role="status">
        {profile.complete ? "Profil dasar lengkap." : "Profil dasar belum lengkap."}
      </p>
      <label className="grid gap-1">
        Nama lengkap
        <input
          name="name"
          className={control}
          required
          autoComplete="name"
          maxLength={120}
          defaultValue={profile.name}
        />
      </label>
      <label className="grid gap-1">
        Email Google
        <input className={control} type="email" value={profile.email} readOnly />
      </label>
      <label className="grid gap-1">
        WhatsApp
        <input
          name="phoneE164"
          className={control}
          type="tel"
          autoComplete="tel"
          placeholder="+62812…"
          required
          defaultValue={profile.phoneE164 ?? ""}
        />
      </label>
      <label className="grid gap-1">
        Provinsi
        <select
          className={control}
          required
          value={province}
          onChange={(event) => {
            setProvince(event.target.value);
            setCity("");
          }}
        >
          <option value="">Pilih provinsi</option>
          {provinces.data?.map(({ code, name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {provinces.isError && (
        <ErrorNotice error={provinces.error} onRetry={() => provinces.refetch()} />
      )}
      <label className="grid gap-1">
        Kota atau kabupaten
        <select
          className={control}
          required
          value={city}
          disabled={!province || cities.isPending}
          onChange={(event) => setCity(event.target.value)}
        >
          <option value="">Pilih kota atau kabupaten</option>
          {cities.data?.map(({ code, name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {cities.isError && <ErrorNotice error={cities.error} onRetry={() => cities.refetch()} />}
      <label className="grid gap-1">
        Kecamatan (opsional)
        <input
          name="districtName"
          className={control}
          maxLength={120}
          defaultValue={profile.districtName ?? ""}
        />
      </label>
      <label className="grid gap-1">
        Nama usaha (opsional)
        <input
          name="businessName"
          className={control}
          maxLength={160}
          defaultValue={profile.businessName ?? ""}
        />
      </label>
      <label className="grid gap-1">
        Alamat usaha (opsional)
        <textarea
          name="businessAddress"
          className={control}
          maxLength={500}
          rows={3}
          defaultValue={profile.businessAddress ?? ""}
        />
      </label>
      {invalid && (
        <p role="alert" className="text-danger-strong">
          {invalid}
        </p>
      )}
      {save.error && <ErrorNotice error={save.error} />}
      <Button type="submit" size="lg" busy={save.isPending}>
        Simpan profil
      </Button>
    </form>
  );
}
