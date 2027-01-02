import { ExternalLink } from "lucide-react";
import { ButtonLink } from "@/components/atoms/Button";
import { LoadingSkeleton } from "@/components/atoms/Skeleton";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { PageHeader } from "@/components/molecules/PageHeader";
import { useAuthorizationKey } from "@/session/private-data";
import { useLandingSettings } from "./api";
import { HeroTextForm } from "./components/HeroTextForm";

/** Teks bagian utama halaman depan. Hanya Super Admin. */
export default function LandingSettingsPage() {
  const authorization = useAuthorizationKey();
  return <LandingSettingsView key={authorization} />;
}

function LandingSettingsView() {
  const settings = useLandingSettings();
  return (
    <>
      <PageHeader
        title="Halaman Depan"
        description="Teks bagian utama yang pertama dilihat pengunjung. Perubahan langsung tampil sesudah disimpan."
        actions={
          <ButtonLink href="/" variant="secondary" target="_blank" rel="noopener">
            <ExternalLink aria-hidden="true" className="size-4" />
            Buka halaman depan
          </ButtonLink>
        }
      />
      {settings.isPending && <LoadingSkeleton label="Memuat teks halaman depan…" rows={8} />}
      {settings.isError && (
        <ErrorNotice error={settings.error} onRetry={() => settings.refetch()} />
      )}
      {settings.data && <HeroTextForm key={settings.data.version} settings={settings.data} />}
    </>
  );
}
