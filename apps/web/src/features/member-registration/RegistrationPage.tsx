import {
  type PublicRegistration,
  publicRegistrationResponseSchema,
  registerMemberResponseSchema,
} from "@cic/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Brand } from "@/components/atoms/Brand";
import { Button } from "@/components/atoms/Button";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { ApiError, apiGetUnbound, apiSend } from "@/lib/api-client";
import { TurnstileWidget } from "./TurnstileWidget";

type Form = NonNullable<Extract<PublicRegistration, { isOpen: true }>["form"]>;
const registrationKey = ["public-member-registration"];
const inputClass = "min-h-11 rounded-control border border-line bg-surface px-3 py-2";
async function load(
  province: string,
  signal: AbortSignal,
  expected?: string,
): Promise<{ data: PublicRegistration; context: string | null }> {
  let context: string | null = null;
  const { data } = await apiGetUnbound(
    `/public/registration?${province ? new URLSearchParams({ province }) : ""}`,
    publicRegistrationResponseSchema,
    {
      signal,
      headers: expected ? { "X-Registration-Context": expected } : {},
      receiveHeaders: (headers) => {
        context = headers.get("X-Registration-Context");
      },
    },
  );
  return { data, context };
}

function JoinMemberForm({
  form,
  context,
  refresh,
}: {
  form: Form;
  context: string;
  refresh: () => void;
}) {
  const client = useQueryClient();
  const [province, setProvince] = useState("");
  const [token, setToken] = useState("");
  const [challenge, setChallenge] = useState(0);
  const sitekey = import.meta.env.VITE_MEMBER_TURNSTILE_SITE_KEY as string | undefined;
  const cities = useQuery({
    queryKey: [...registrationKey, context, province],
    queryFn: ({ signal }) => load(province, signal, context),
    gcTime: 0,
    enabled: Boolean(province),
    select: ({ data }) => (data.isOpen ? (data.form?.cities ?? []) : []),
  });
  const submit = useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      apiSend("POST", "/public/members", input, registerMemberResponseSchema, {
        "X-Registration-Context": context,
      }),
    onSuccess: () => {
      client.clear();
      window.location.assign("/portal");
    },
    onError: (error) => {
      setToken("");
      setChallenge((value) => value + 1);
      if (error instanceof ApiError && [401, 403, 409].includes(error.status)) refresh();
    },
  });

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || submit.isPending) return;
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? "").trim();
    submit.mutate({
      name: text("name"),
      phoneE164: text("phoneE164"),
      cityCode: text("cityCode"),
      districtName: text("districtName"),
      businessName: text("businessName"),
      businessSectorOptionId: text("businessSectorOptionId"),
      businessAddress: text("businessAddress") || null,
      consent: fields.has("consent"),
      consentVersion: form.consent.version,
      turnstileToken: token,
    });
  }

  return (
    <form onSubmit={send} className="grid gap-4">
      <label className="grid gap-1">
        Email Google
        <input className={inputClass} type="email" value={form.email} readOnly />
      </label>
      <label className="grid gap-1">
        Nama lengkap
        <input className={inputClass} name="name" autoComplete="name" required maxLength={120} />
      </label>
      <label className="grid gap-1">
        Nomor WhatsApp
        <input
          className={inputClass}
          name="phoneE164"
          type="tel"
          autoComplete="tel"
          placeholder="+628..."
          required
        />
      </label>
      <label className="grid gap-1">
        Provinsi
        <select
          className={inputClass}
          value={province}
          required
          onChange={(event) => setProvince(event.target.value)}
        >
          <option value="">Pilih provinsi</option>
          {form.provinces.map(({ code, name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        Kota atau kabupaten
        <select
          className={inputClass}
          name="cityCode"
          key={province}
          required
          disabled={!province || cities.isFetching}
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
        Kecamatan
        <input className={inputClass} name="districtName" required maxLength={120} />
      </label>
      <label className="grid gap-1">
        Nama usaha
        <input className={inputClass} name="businessName" required maxLength={160} />
      </label>
      <label className="grid gap-1">
        Jenis bisnis
        <select className={inputClass} name="businessSectorOptionId" required>
          <option value="">Pilih jenis bisnis</option>
          {form.sectors.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        Alamat usaha (opsional)
        <textarea className={inputClass} name="businessAddress" maxLength={500} />
      </label>
      <section className="grid gap-3" aria-label="Persetujuan pemrosesan data">
        <p className="whitespace-pre-wrap">{form.consent.body}</p>
        <label className="flex items-start gap-2">
          <input type="checkbox" name="consent" required className="mt-1" />
          Saya setuju dengan pemrosesan data sesuai teks di atas.
        </label>
      </section>
      {sitekey ? (
        <TurnstileWidget
          key={challenge}
          sitekey={sitekey}
          onToken={setToken}
          onRetry={() => setChallenge((value) => value + 1)}
        />
      ) : (
        <p role="status">Pemeriksaan keamanan belum tersedia.</p>
      )}
      {submit.isError && <ErrorNotice error={submit.error} />}
      <Button type="submit" disabled={!token || submit.isPending || submit.isSuccess}>
        {submit.isPending ? "Mengirim..." : "Daftar Member"}
      </Button>
    </form>
  );
}

export default function RegistrationPage() {
  const status = useQuery({
    queryKey: registrationKey,
    queryFn: ({ signal }) => load("", signal),
    staleTime: 0,
    gcTime: 0,
  });
  const data = status.data?.data;
  const context = status.data?.context;
  return (
    <main className="mx-auto grid max-w-xl gap-5 px-5 py-10">
      <Brand />
      <h1 className="text-2xl font-semibold">Pendaftaran Member</h1>
      {status.isPending && <p role="status">Memuat pendaftaran...</p>}
      {status.isError && <ErrorNotice error={status.error} onRetry={() => status.refetch()} />}
      {data?.isOpen === false && <p>Pendaftaran Member sedang ditutup.</p>}
      {data?.isOpen &&
        (data.form && context ? (
          <JoinMemberForm
            key={context + data.form.consent.version}
            form={data.form}
            context={context}
            refresh={() => void status.refetch()}
          />
        ) : (
          <a href="/auth/google/start?door=member" className="text-brand underline">
            Lanjut dengan Google
          </a>
        ))}
      <a href="/portal/masuk" className="text-brand underline">
        Kembali ke pintu Member
      </a>
    </main>
  );
}
