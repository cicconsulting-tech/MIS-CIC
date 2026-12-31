import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/atoms/Input";

type SearchProps = { label: string; value: string; onChange: (value: string) => void };

/** Menunggu pengguna berhenti mengetik, supaya server tidak dipanggil di setiap huruf. */
export function SearchInput({ label, value, onChange }: SearchProps) {
  const [text, setText] = useState(value);
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => latest.current(text), 300);
    return () => clearTimeout(timer);
  }, [text, value]);

  return (
    <div className="relative min-w-0 flex-1 max-desktop:basis-full">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-soft"
      />
      <Input
        type="search"
        // Kata pencarian bisa berupa nama orang; peramban tidak perlu mengingatnya.
        autoComplete="off"
        aria-label={label}
        placeholder={label}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="w-full pl-9"
      />
    </div>
  );
}
