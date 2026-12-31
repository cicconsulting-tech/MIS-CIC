import { type MemberProfileData, updateMemberProfileSchema } from "@cic/contracts";
import { type FormEvent, useState } from "react";
import { StatusBadge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { SelectField, TextAreaField, TextField } from "@/components/molecules/FormField";
import { PageHeader } from "@/components/molecules/PageHeader";
import { useAuthorizationKey } from "@/session/private-data";
import { useMemberProfile, useMemberRegions, useSaveMemberProfile } from "./member-profile-api";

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
      <details className="mt-4 max-w-lg rounded-panel border border-line bg-surface px-4">
        <summary className="min-h-11 cursor-pointer py-3 font-medium text-brand-strong">
          Persetujuan dan data pribadi
        </summary>
        <p className="pb-4 text-sm leading-relaxed text-ink-soft">
          Untuk meminta penarikan persetujuan, hubungi pihak CORe ISEC Consulting yang mengundang
          Anda. Setelah diproses, akun dinonaktifkan dan Anda keluar dari semua perangkat.
          Permintaan penghapusan data disampaikan secara terpisah.
        </p>
      </details>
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
      className="mt-4 grid min-w-0 max-w-lg gap-5 rounded-panel border border-line bg-surface p-4 sm:p-6"
    >
      <p role="status">
        <StatusBadge tone={profile.complete ? "success" : "attention"}>
          {profile.complete ? "Profil dasar lengkap." : "Profil dasar belum lengkap."}
        </StatusBadge>
      </p>
      <fieldset className="grid min-w-0 gap-3">
        <legend className="mb-2 font-display text-lg font-semibold text-brand-strong">
          Data akun
        </legend>
        <TextField
          label="Nama lengkap"
          name="name"
          required
          autoComplete="name"
          maxLength={120}
          defaultValue={profile.name}
        />
        <TextField label="Email Google" type="email" value={profile.email} readOnly />
        <TextField
          label="WhatsApp"
          name="phoneE164"
          type="tel"
          autoComplete="tel"
          placeholder="+62812?"
          required
          defaultValue={profile.phoneE164 ?? ""}
        />
      </fieldset>
      <fieldset className="grid min-w-0 gap-3 border-t border-line pt-3">
        <legend className="pr-2 font-display text-lg font-semibold text-brand-strong">
          Lokasi dan usaha
        </legend>
        <SelectField
          label="Provinsi"
          required
          value={province}
          choices={[
            { value: "", label: "Pilih provinsi" },
            ...(provinces.data ?? []).map(({ code, name }) => ({ value: code, label: name })),
          ]}
          onChange={(event) => {
            setProvince(event.target.value);
            setCity("");
          }}
        />
        {provinces.isError && (
          <ErrorNotice error={provinces.error} onRetry={() => provinces.refetch()} />
        )}
        <SelectField
          label="Kota atau kabupaten"
          required
          value={city}
          disabled={!province || cities.isPending}
          choices={[
            { value: "", label: "Pilih kota atau kabupaten" },
            ...(cities.data ?? []).map(({ code, name }) => ({ value: code, label: name })),
          ]}
          onChange={(event) => setCity(event.target.value)}
        />
        {cities.isError && <ErrorNotice error={cities.error} onRetry={() => cities.refetch()} />}
        <TextField
          label="Kecamatan (opsional)"
          name="districtName"
          maxLength={120}
          defaultValue={profile.districtName ?? ""}
        />
        <TextField
          label="Nama usaha (opsional)"
          name="businessName"
          maxLength={160}
          defaultValue={profile.businessName ?? ""}
        />
        <TextAreaField
          label="Alamat usaha (opsional)"
          name="businessAddress"
          maxLength={500}
          rows={3}
          defaultValue={profile.businessAddress ?? ""}
        />
      </fieldset>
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
