import { useEffect, useState } from "react";
import { Button } from "@/components/atoms/Button";
import type { ConsultantDirectory, LandingDirectorySource } from "../../landing.types";
import { ConsultantSection, ConsultantSectionFrame } from "./ConsultantSection";

type State =
  { status: "loading" | "error" } | { status: "success"; directory: ConsultantDirectory };

export default function DynamicConsultantSection({ source }: { source: LandingDirectorySource }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <DirectoryAttempt
      key={attempt}
      source={source}
      retry={() => setAttempt((current) => current + 1)}
    />
  );
}

function DirectoryAttempt({
  source,
  retry,
}: {
  source: LandingDirectorySource;
  retry: () => void;
}) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    void source.load(controller.signal).then(
      (directory) => {
        if (!controller.signal.aborted) setState({ status: "success", directory });
      },
      () => {
        if (!controller.signal.aborted) setState({ status: "error" });
      },
    );
    return () => controller.abort();
  }, [source]);

  if (state.status === "success" && state.directory.people.length > 0)
    return <ConsultantSection directory={state.directory} />;

  return (
    <ConsultantSectionFrame>
      <div className="mt-6 text-center text-sm text-ink-soft">
        {state.status === "loading" && <p role="status">Memuat direktori konsultan…</p>}
        {state.status === "success" && (
          <p role="status">Belum ada profil konsultan yang tersedia.</p>
        )}
        {state.status === "error" && (
          <>
            <p role="alert">Direktori konsultan belum bisa dimuat.</p>
            <Button className="mt-3" variant="secondary" onClick={retry}>
              Coba lagi
            </Button>
          </>
        )}
      </div>
    </ConsultantSectionFrame>
  );
}
