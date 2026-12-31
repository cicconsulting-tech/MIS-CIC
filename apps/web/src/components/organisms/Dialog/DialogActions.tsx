import type { ReactNode } from "react";
import { Button } from "@/components/atoms/Button";

/**
 * Baris terakhir dialog. Menempel di bawah, supaya tombolnya terjangkau di formulir panjang. Jarak
 * negatifnya menutup jarak dalam `Dialog`, termasuk area aman iPhone, sehingga isinya tidak mengintip.
 */
export function DialogActions({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="sticky -bottom-[calc(--spacing(5)+env(safe-area-inset-bottom))] z-10 -mx-5 mt-3 -mb-[calc(--spacing(5)+env(safe-area-inset-bottom))] flex justify-end gap-3 border-t border-line bg-surface px-5 pt-4 pb-[calc(--spacing(4)+env(safe-area-inset-bottom))]">
      <Button variant="secondary" onClick={onClose}>
        Batal
      </Button>
      {children}
    </div>
  );
}
