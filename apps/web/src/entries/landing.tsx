import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { consultantMap } from "@/features/landing/consultant-map";
import { loadPublicDirectory } from "@/features/landing/directory-api";
import { loadHeroText } from "@/features/landing/hero";
import { LandingPage } from "@/features/landing/LandingPage";
import type { LandingDirectorySource, LandingPreview } from "@/features/landing/landing.types";

const root = document.getElementById("root");
if (!root) throw new Error("Elemen #root tidak ada");

/*
 * Mode pratinjau hanya untuk `vite --mode demo`. Pada build biasa syarat ini menjadi konstanta
 * salah, sehingga data contoh tidak ikut dibundel.
 */
const preview: Promise<LandingPreview | undefined> =
  import.meta.env.MODE === "demo"
    ? import("@/features/landing/fixtures/preview").then((module) => module.landingPreview)
    : Promise.resolve(undefined);

// Preview lokal memakai dev server. Artefak development hanya menampilkan demo di domain development.
const directory: Promise<LandingDirectorySource | undefined> =
  (import.meta.env.DEV && import.meta.env.MODE === "directory-mock") ||
  (import.meta.env.MODE === "development-preview" &&
    location.hostname === "dev.coreisecconsulting.my.id")
    ? import("@/features/landing/fixtures/directory-mock").then(
        (module) => module.mockDirectorySource,
      )
    : Promise.resolve(
        import.meta.env.MODE === "demo"
          ? undefined
          : { load: loadPublicDirectory, map: consultantMap },
      );

void Promise.all([preview, directory]).then(([data, directorySource]) => {
  createRoot(root).render(
    <StrictMode>
      <LandingPage
        preview={data}
        directorySource={directorySource}
        loadHero={data ? undefined : loadHeroText}
      />
    </StrictMode>,
  );
});
