import {
  loginOptionsSchema,
  type MemberDoorFailure,
  memberDoorFailureSchema,
} from "@cic/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation, useSearchParams } from "react-router";
import { Button } from "@/components/atoms/Button";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { GoogleSignInButton } from "@/components/molecules/GoogleSignInButton";
import { LoginTabs } from "@/components/molecules/LoginTabs";
import { AuthLayout } from "@/components/templates/AuthLayout";
import { authGet, authPost } from "@/lib/api-client";
import { cameFromTab, loginDoors, loginTabs } from "@/lib/login-doors";
import { internalPanel } from "./content";

const failures: Record<MemberDoorFailure, string> = {
  "belum-terdaftar":
    "Email Google ini belum terdaftar. Minta Super Admin mendaftarkannya, atau pakai akun lain.",
  "akun-nonaktif": "Akun Anda sedang dinonaktifkan. Hubungi Super Admin.",
  "akun-google-berbeda":
    "Email ini sudah tertaut ke akun Google lain. Minta Super Admin memeriksanya.",
  "salah-pintu": "Akun ini bukan akun tim atau konsultan. Masuk lewat tab Member / Klien.",
  "pendaftaran-ditutup": "Pendaftaran Member sedang ditutup.",
  "email-tidak-didukung": "Email Google ini belum dapat digunakan untuk pendaftaran.",
  dibatalkan: "Login dibatalkan. Anda bisa mencobanya lagi.",
  gangguan: "Login belum berhasil. Coba sekali lagi.",
  "belum-disiapkan": "Login Google belum disiapkan di server ini.",
};

export default function LoginPage() {
  const [search] = useSearchParams();
  const { state } = useLocation();
  const failure = memberDoorFailureSchema.safeParse(search.get("gagal"));
  const options = useQuery({
    queryKey: ["login-options", "internal"],
    queryFn: () => authGet("/options", loginOptionsSchema),
    select: (response) => response.data,
  });
  const localLogin = useMutation({
    mutationFn: (userId: string) => authPost("/local", { userId }),
    onSuccess: () => window.location.assign("/app"),
  });

  return (
    <AuthLayout
      title="Portal Tim & Konsultan"
      badge="Akses Khusus"
      lead="Masuk ke dashboard pengelolaan konsultasi CORe ISEC."
      tabs={
        <LoginTabs
          label="Jenis akun"
          tabs={loginTabs}
          active={loginDoors.internal}
          focusActive={cameFromTab(state)}
        />
      }
      panel={internalPanel}
      homeHref="/"
    >
      <p>Khusus tim dan konsultan CORe ISEC. Gunakan email Google yang sudah didaftarkan.</p>
      {failure.success && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-surface p-4 text-danger">
          {failures[failure.data]}
        </p>
      )}
      {options.isError && <ErrorNotice error={options.error} onRetry={() => options.refetch()} />}
      {options.data?.google && <GoogleSignInButton href="/auth/google/start" />}
      {options.data && !options.data.google && options.data.localUsers.length === 0 && (
        <p>{failures["belum-disiapkan"]}</p>
      )}
      {options.data && options.data.localUsers.length > 0 && (
        <section className="rounded-lg border border-line bg-surface p-4">
          <h2 className="font-semibold">Akun contoh</h2>
          <p className="mt-1 mb-3 text-sm text-ink-soft">
            Hanya ada di komputer pengembangan. Ganti akun untuk mencoba tampilan setiap peran.
          </p>
          <div className="grid gap-2">
            {options.data.localUsers.map(({ id, name }) => (
              <Button
                key={id}
                variant="secondary"
                disabled={localLogin.isPending}
                onClick={() => localLogin.mutate(id)}
              >
                {name}
              </Button>
            ))}
          </div>
          {localLogin.isError && <ErrorNotice error={localLogin.error} />}
        </section>
      )}
      <p className="text-sm text-ink-soft">
        Tidak bisa masuk? Pastikan email Anda sudah didaftarkan oleh Super Admin.
      </p>
    </AuthLayout>
  );
}
