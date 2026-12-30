import type { TurnstileAction } from "@cic/contracts";
import { useEffect, useRef, useState } from "react";

type Widget = {
  render(
    element: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      size: "compact";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": (code?: string) => void;
    },
  ): string;
  remove(id: string): void;
};
const widget = () => (window as Window & { turnstile?: Widget }).turnstile;
let loading: Promise<Widget> | undefined;

/**
 * Kesalahan pengaturan, bukan gangguan sesaat: site key tidak dikenal, dimatikan, atau alamatnya belum
 * diizinkan. https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/
 */
const MISCONFIGURED = new Set(["110100", "110110", "110200", "400020", "400021", "400070"]);

function loadWidget(): Promise<Widget> {
  const ready = widget();
  if (ready) return Promise.resolve(ready);
  loading ??= new Promise<Widget>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    const fail = () => {
      script.remove();
      loading = undefined;
      reject(new Error("Pemeriksaan keamanan tidak tersedia."));
    };
    script.onload = () => {
      const api = widget();
      if (api) resolve(api);
      else fail();
    };
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}

/** Halamannya harus diizinkan memuat Turnstile di `public/_headers`. */
export function TurnstileWidget({
  sitekey,
  action,
  misconfigured,
  onToken,
  onRetry,
}: {
  sitekey: string;
  action: TurnstileAction;
  /** Pesan bila site key atau alamatnya salah diatur; mencoba lagi tidak menolong. */
  misconfigured: string;
  onToken: (token: string) => void;
  onRetry: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [failure, setFailure] = useState<"temporary" | "settings" | null>(null);

  useEffect(() => {
    let active = true;
    let remove: (() => void) | undefined;
    const fail = (code?: unknown) => {
      if (!active) return;
      onToken("");
      setFailure(MISCONFIGURED.has(String(code)) ? "settings" : "temporary");
    };
    loadWidget()
      .then((api) => {
        if (!active || !container.current) return;
        const id = api.render(container.current, {
          sitekey,
          action,
          size: "compact",
          callback: (token) => {
            if (active) onToken(token);
          },
          "expired-callback": () => {
            if (active) onToken("");
          },
          "error-callback": fail,
        });
        remove = () => api.remove(id);
      })
      .catch(fail);
    return () => {
      active = false;
      remove?.();
    };
  }, [action, onToken, sitekey]);

  return (
    <div>
      <div ref={container} />
      {failure === "settings" && (
        <p role="alert" className="text-danger">
          {misconfigured}
        </p>
      )}
      {failure === "temporary" && (
        <p role="status" className="text-danger">
          Pemeriksaan keamanan gagal.{" "}
          <button type="button" className="min-h-11 underline" onClick={onRetry}>
            Coba lagi
          </button>
        </p>
      )}
    </div>
  );
}
