import {
  loginOptionsSchema,
  type MemberDoorFailure,
  memberDoorFailureSchema,
  type PublicRegistration,
  publicRegistrationResponseSchema,
  registerMemberResponseSchema,
} from "@cic/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useSearchParams } from "react-router";
import { Button, ButtonLink } from "@/components/atoms/Button";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { ApiError, apiGetUnbound, apiSend, authGet, authPost } from "@/lib/api-client";
import { MemberEntryLayout } from "./components/MemberEntryLayout";
import { TurnstileWidget } from "./TurnstileWidget";

type Form = NonNullable<Extract<PublicRegistration, { isOpen: true }>["form"]>;
const registrationKey = ["public-member-registration"];
const inputClass = "min-h-11 rounded-control border border-line bg-surface px-3 py-2";
async function load(
  signal: AbortSignal,
): Promise<{ data: PublicRegistration; context: string | null }> {
  let context: string | null = null;
  const { data } = await apiGetUnbound("/public/registration", publicRegistrationResponseSchema, {
    signal,
    receiveHeaders: (headers) => {
      context = headers.get("X-Registration-Context");
    },
  });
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
  const [token, setToken] = useState("");
  const [challenge, setChallenge] = useState(0);
  const sitekey = import.meta.env.VITE_MEMBER_TURNSTILE_SITE_KEY as string | undefined;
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
    submit.mutate({
      ...(form.googleName === null && { name: String(fields.get("name") ?? "").trim() }),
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
      {form.googleName === null ? (
        <label className="grid gap-1">
          Nama lengkap
          <input className={inputClass} name="name" autoComplete="name" required maxLength={120} />
        </label>
      ) : (
        <p className="font-medium">{form.googleName}</p>
      )}
      <section className="grid gap-3" aria-label="Persetujuan pemrosesan data">
        <p className="whitespace-pre-wrap">{form.consent.body}</p>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" name="consent" required className="size-5 shrink-0" />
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
      <Button type="submit" size="lg" disabled={!token || submit.isPending || submit.isSuccess}>
        {submit.isPending ? "Mengirim\u2026" : "Daftar Member"}
      </Button>
    </form>
  );
}

const failures: Record<MemberDoorFailure, string> = {
  "belum-terdaftar": "Akun Google ini belum terdaftar sebagai Member.",
  "belum-disiapkan": "Login Google belum tersedia.",
  "pendaftaran-ditutup": "Pendaftaran Member sedang ditutup.",
  "akun-nonaktif": "Akun Anda sedang dinonaktifkan. Hubungi Admin.",
  "perlu-diperiksa": "Login ini perlu diperiksa dulu. Hubungi Admin.",
  "salah-pintu": "Gunakan pintu masuk yang sesuai dengan akun Anda.",
  "email-tidak-didukung": "Email Google ini belum dapat digunakan untuk pendaftaran.",
  "akun-google-berbeda": "Email ini sudah tertaut ke akun Google lain.",
  dibatalkan: "Login dibatalkan. Silakan coba lagi.",
  gangguan: "Login belum berhasil. Silakan coba lagi.",
};

export default function RegistrationPage() {
  const [params] = useSearchParams();
  const continuing = params.get("lanjut") === "daftar";
  const failure = memberDoorFailureSchema.safeParse(params.get("gagal"));
  const status = useQuery({
    queryKey: registrationKey,
    queryFn: ({ signal }) => load(signal),
    enabled: continuing,
    staleTime: 0,
    gcTime: 0,
  });
  const options = useQuery({
    queryKey: ["login-options", "member"],
    queryFn: () => authGet("/options?door=member", loginOptionsSchema),
    select: (response) => response.data,
  });
  const localLogin = useMutation({
    mutationFn: (userId: string) => authPost("/local?door=member", { userId }),
    onSuccess: () => window.location.assign("/portal"),
  });
  const data = status.data?.data;
  const context = status.data?.context;
  const form = !status.isError && data?.isOpen && context ? data.form : undefined;
  const message = failure.success ? failures[failure.data] : null;

  return (
    <MemberEntryLayout>
      <div className={form ? "text-left" : "text-center"}>
        <h1 className="font-display text-3xl leading-tight font-bold text-ink desktop:text-[2.5rem]">
          {form ? "Persetujuan pendaftaran" : "Selamat Datang"}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-ink-soft desktop:text-lg">
          {form
            ? "Baca persetujuan sebelum membuat akun Member."
            : "Temukan solusi dan kembangkan bisnis Anda bersama CIC."}
        </p>
      </div>
      {message && (
        <p role="alert" className="rounded-control border border-line p-3">
          {message}
        </p>
      )}
      {continuing && status.isPending && <p role="status">Memuat pendaftaran&hellip;</p>}
      {status.isError && <ErrorNotice error={status.error} onRetry={() => status.refetch()} />}
      {continuing && data && !form && (
        <p role="status">
          {data.isOpen
            ? "Sesi pendaftaran berakhir. Mulai lagi dengan Google."
            : "Pendaftaran Member sedang ditutup."}
        </p>
      )}
      {form && context ? (
        <JoinMemberForm
          key={context + form.consent.version}
          form={form}
          context={context}
          refresh={() => void status.refetch()}
        />
      ) : (
        <>
          {options.isError && (
            <ErrorNotice error={options.error} onRetry={() => options.refetch()} />
          )}
          {options.isPending && (
            <p role="status" className="text-center">
              Memuat pilihan masuk&hellip;
            </p>
          )}
          {options.data?.google && (
            <ButtonLink
              href="/auth/google/start?door=member"
              size="lg"
              variant="secondary"
              className="w-full gap-3 shadow-sm"
            >
              <GoogleMark /> Masuk dengan Google
            </ButtonLink>
          )}
          {options.data && !options.data.google && options.data.localUsers.length === 0 && (
            <p role="status" className="text-center">
              Login Google belum tersedia.
            </p>
          )}
          {localLogin.isError && <ErrorNotice error={localLogin.error} />}
          {options.data?.localUsers.map(({ id, name }) => (
            <Button
              key={id}
              variant="secondary"
              onClick={() => localLogin.mutate(id)}
              disabled={localLogin.isPending}
            >
              {name}
            </Button>
          ))}
        </>
      )}
    </MemberEntryLayout>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-6 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M43.6 20.5H42V20H24v8h11.3A12 12 0 1 1 32 15.1l5.7-5.7A20 20 0 1 0 44 24c0-1.2-.1-2.4-.4-3.5Z"
      />
      <path
        fill="#34A853"
        d="M24 44c5.4 0 10.2-2 13.8-5.5L31.6 33A12 12 0 0 1 12.7 28l-6.5 5A20 20 0 0 0 24 44Z"
      />
      <path fill="#FBBC05" d="M12.7 28a12 12 0 0 1 0-8l-6.5-5a20 20 0 0 0 0 18Z" />
      <path
        fill="#EA4335"
        d="M24 12c3 0 5.8 1.1 8 3.1l5.7-5.7A20 20 0 0 0 6.2 15l6.5 5A12 12 0 0 1 24 12Z"
      />
    </svg>
  );
}
