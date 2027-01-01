import type { ReactNode } from "react";

/** Isian berdampingan di desktop, berurutan ke bawah di HP. Isian panjang tetap selebar formulir. */
export function FieldRow({ children }: { children: ReactNode }) {
  return (
    <div className="grid items-start gap-x-4 gap-y-3 desktop:grid-cols-2 desktop:[&>:has(textarea)]:col-span-full desktop:[&>[role=alert]]:col-span-full">
      {children}
    </div>
  );
}
