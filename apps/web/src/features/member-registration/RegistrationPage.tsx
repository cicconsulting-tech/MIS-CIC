import {
  loginOptionsSchema,
  type MemberDoorFailure,
  memberDoorFailureSchema,
  type PublicRegistration,
  publicRegistrationResponseSchema,
  registerMemberResponseSchema,
  TURNSTILE_ACTIONS,
} from "@cic/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { Button } from "@/components/atoms/Button";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { TextField } from "@/components/molecules/FormField";
import { GoogleSignInButton } from "@/components/molecules/GoogleSignInButton";
import { LoginTabs } from "@/components/molecules/LoginTabs";
import { TurnstileWidget } from "@/components/molecules/TurnstileWidget";
import { AuthLayout } from "@/components/templates/AuthLayout";
import { ApiError, apiGetUnbound, apiSend, authGet, authPost } from "@/lib/api-client";
import { cameFromTab, loginDoors, loginTabs } from "@/lib/login-doors";
import { memberPanel } from "./content";

type Form = NonNullable<Extract<PublicRegistration, { isOpen: true }>["form"]>;
const registrationKey = ["public-member-registration"];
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
    <form onSubmit={send} className="grid min-w-0 gap-5">
      <TextField label="Email Google" type="email" value={form.email} readOnly />
      {form.googleName === null ? (
        <TextField label="Nama lengkap" name="name" autoComplete="name" required maxLength={120} />
      ) : (
        <p className="wrap-anywhere font-medium">{form.googleName}</p>
      )}
      <section className="grid min-w-0 gap-4" aria-label="Persetujuan pemrosesan data">
        <p className="whitespace-pre-wrap wrap-anywhere rounded-panel border border-line bg-surface p-4 text-sm leading-relaxed sm:p-5">
          {form.consent.body}
        </p>
        <label className="flex min-h-11 items-start gap-3 rounded-control border border-line bg-brand-soft p-3.5 text-sm leading-relaxed">
          <input
            type="checkbox"
            name="consent"
            required
            className="mt-0.5 size-5 shrink-0 accent-brand"
          />
          Saya setuju dengan pemrosesan data sesuai teks di atas.
        </label>
      </section>
      <TurnstileWidget
        key={challenge}
        sitekey={form.turnstileSiteKey}
        action={TURNSTILE_ACTIONS.signUp}
        misconfigured="Pendaftaran belum bisa dipakai karena pengaturan pemeriksaan keamanannya bermasalah. Hubungi pihak yang mengundang Anda."
        onToken={setToken}
        onRetry={() => setChallenge((value) => value + 1)}
      />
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
  "salah-pintu": "Akun ini milik tim atau konsultan. Masuk lewat tab Tim & Konsultan.",
  "email-tidak-didukung": "Email Google ini belum dapat digunakan untuk pendaftaran.",
  "akun-google-berbeda": "Email ini sudah tertaut ke akun Google lain.",
  dibatalkan: "Login dibatalkan. Silakan coba lagi.",
  gangguan: "Login belum berhasil. Silakan coba lagi.",
};

export default function RegistrationPage() {
  const [params] = useSearchParams();
  const { state } = useLocation();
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
    <AuthLayout
      title={form ? "Persetujuan pendaftaran" : "Selamat Datang"}
      lead={
        form
          ? "Baca persetujuan sebelum membuat akun Member."
          : "Temukan solusi dan kembangkan bisnis Anda bersama CIC."
      }
      tabs={
        !form && (
          <LoginTabs
            label="Jenis akun"
            tabs={loginTabs}
            active={loginDoors.member}
            focusActive={cameFromTab(state)}
          />
        )
      }
      compactMobile
      panel={memberPanel}
      homeHref="/"
    >
      {!form && <p>Untuk pemilik usaha dan klien CORe ISEC. Masuk dengan akun Google Anda.</p>}
      {message && (
        <p
          role="alert"
          className="rounded-control border border-line bg-accent-soft p-3 text-sm leading-relaxed text-accent-ink"
        >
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
          {options.isPending && <p role="status">Memuat pilihan masuk&hellip;</p>}
          {options.data?.google && <GoogleSignInButton href="/auth/google/start?door=member" />}
          {options.data && !options.data.google && options.data.localUsers.length === 0 && (
            <p role="status">Login Google belum tersedia.</p>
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
    </AuthLayout>
  );
}
