import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { Button } from "@/components/atoms/Button";

/**
 * - `center`: jendela di tengah untuk form dan konfirmasi.
 * - `side`: panel rincian dari kanan setinggi layar (prototipe `#pn.side`, 520 px). Judulnya hanya
 *   dibacakan pembaca layar, karena isinya menampilkan judul sendiri, dan tombol Tutup selalu ada.
 */
const placements = {
  center: "m-auto rounded-panel p-5 max-desktop:mb-0",
  side: "my-0 mr-0 ml-auto h-dvh max-h-none max-w-[520px] p-6 motion-safe:animate-slide-in max-desktop:mt-auto max-desktop:h-fit max-desktop:max-h-[88dvh]",
} as const;

/** Lebar jendela tengah di desktop. `wide` untuk formulir dua kolom. */
const sizes = { normal: "max-w-lg", wide: "max-w-3xl" } as const;

type Props = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  placement?: keyof typeof placements;
  size?: keyof typeof sizes;
};

/**
 * Kembali ke tombol pembuka. Bila tombol itu sudah hilang, dinonaktifkan, atau tersembunyi,
 * `focus()` diam-diam gagal dan fokus jatuh ke `body`; karena itu hasilnya diperiksa, lalu
 * fokus dipindah ke isi utama halaman.
 */
function restoreFocus(opener: HTMLElement | null) {
  if (opener?.isConnected) opener.focus();
  if (opener && document.activeElement === opener) return;
  const main = document.querySelector("main");
  if (!main) return;
  if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
  main.focus();
}

/**
 * Tampilkan hanya saat dibutuhkan: `{open && <Dialog …>}`. Tombol Esc ikut menutupnya. Di HP
 * dialog menjadi lembar bawah; jarak bawahnya ditambah area aman (garis beranda iPhone).
 */
export function Dialog({ title, onClose, children, placement = "center", size = "normal" }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    // Dialog dilepas dari halaman sebelum close(), jadi browser tidak sempat mengembalikan fokus.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      restoreFocus(opener);
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={`w-full bg-surface text-ink shadow-panel backdrop:bg-ink/35 max-desktop:max-w-none max-desktop:rounded-t-sheet max-desktop:rounded-b-none max-desktop:pb-[calc(--spacing(5)+env(safe-area-inset-bottom))] ${placements[placement]} ${placement === "center" ? sizes[size] : ""}`}
    >
      <h2 id={titleId} className={placement === "side" ? "sr-only" : "mb-4 text-lg font-bold"}>
        {title}
      </h2>
      {placement === "side" && (
        // Tetap terlihat saat isinya digulir, tanpa mengambil tempat di atas isi.
        <div className="sticky -top-2.5 z-10 -mt-2.5 -mr-2.5 mb-2.5 flex h-0 items-start justify-end">
          <Button
            variant="secondary"
            aria-label="Tutup"
            onClick={onClose}
            className="w-11 shrink-0 px-0! desktop:w-10"
          >
            <X aria-hidden="true" className="size-5 shrink-0" />
          </Button>
        </div>
      )}
      {children}
    </dialog>
  );
}
