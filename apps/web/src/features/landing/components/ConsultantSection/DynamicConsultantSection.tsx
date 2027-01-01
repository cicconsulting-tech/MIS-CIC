import { useEffect, useState } from "react";
import { Button } from "@/components/atoms/Button";
import type { ConsultantDirectory, LandingDirectorySource } from "../../landing.types";
import { ConsultantSection } from "./ConsultantSection";

type State =
  { status: "loading" | "error" } | { status: "success"; directory: ConsultantDirectory };

const nobody: ConsultantDirectory = { people: [], expertise: [], note: "" };

export default function DynamicConsultantSection({ source }: { source: LandingDirectorySource }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>({ status: "loading" });

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` memicu permintaan ulang.
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    void source.load(controller.signal).then(
      (directory) => {
        if (!controller.signal.aborted) setState({ status: "success", directory });
      },
      () => {
        if (!controller.signal.aborted) setState({ status: "error" });
      },
    );
    return () => controller.abort();
  }, [source, attempt]);

  // Petanya berkas statis, jadi tetap tampil saat profilnya kosong, dimuat, atau gagal dimuat.
  const directory = state.status === "success" ? state.directory : nobody;
  return (
    <ConsultantSection directory={{ ...directory, map: source.map }}>
      {state.status === "loading" && <p role="status">Memuat direktori konsultan…</p>}
      {state.status === "success" && (
        <p role="status">
          Belum ada profil konsultan yang tersedia. Daerah dan spesialisasinya tampil di sini
          setelah profilnya dipublikasikan.
        </p>
      )}
      {state.status === "error" && (
        <>
          <p role="alert">Direktori konsultan belum bisa dimuat.</p>
          <Button variant="secondary" onClick={() => setAttempt((current) => current + 1)}>
            Coba lagi
          </Button>
        </>
      )}
    </ConsultantSection>
  );
}
