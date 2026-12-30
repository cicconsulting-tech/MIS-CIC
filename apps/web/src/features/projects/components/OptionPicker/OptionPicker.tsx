import type { UseQueryResult } from "@tanstack/react-query";
import type { Choice } from "@/components/atoms/Select";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { SelectField } from "@/components/molecules/FormField";
import { SearchInput } from "@/components/molecules/SearchField";
import type { PickerOptions } from "../../api";

type Props = {
  label: string;
  searchLabel: string;
  options: UseQueryResult<PickerOptions>;
  search: string;
  onSearch: (q: string) => void;
  /** Disimpan utuh, supaya pilihannya tetap tampil walau pencariannya berganti. */
  value: Choice | null;
  onChange: (choice: Choice | null) => void;
  error?: string | undefined;
  hint?: string;
};

/** Pilihan yang dicari di server, paling banyak 50 sekali tampil. */
export function OptionPicker(props: Props) {
  const { label, searchLabel, options, search, onSearch, value, onChange, error, hint } = props;
  const found = options.data?.choices ?? [];
  const notReady = options.data?.notReady ?? [];
  const isListed = value !== null && found.some((choice) => choice.value === value.value);
  const choices = value && !isListed ? [value, ...found] : found;
  const empty = options.isPending
    ? "Memuat…"
    : choices.length === 0
      ? "Tidak ada yang cocok"
      : "Pilih…";
  return (
    <div className="grid gap-2">
      <SearchInput label={searchLabel} value={search} onChange={onSearch} />
      {options.isError ? (
        <ErrorNotice error={options.error} onRetry={() => options.refetch()} />
      ) : (
        <SelectField
          label={label}
          choices={[{ value: "", label: empty }, ...choices]}
          value={value?.value ?? ""}
          onChange={({ target }) =>
            onChange(choices.find((choice) => choice.value === target.value) ?? null)
          }
          error={error}
          {...(hint ? { hint } : {})}
        />
      )}
      {notReady.length > 0 && (
        // Terbuka sendiri bila tidak ada yang bisa dipilih: di sinilah pengguna biasanya buntu.
        <details open={found.length === 0} className="text-small text-ink-soft">
          <summary className="min-h-11 cursor-pointer content-center font-medium">
            Belum bisa dipilih ({notReady.length})
          </summary>
          <ul className="grid gap-2">
            {notReady.map(({ key, label: name, reason, href }) => (
              <li key={key}>
                {/* Di tab baru, supaya isian formulir ini tidak hilang. */}
                <a href={href} target="_blank" rel="noopener" className="font-medium underline">
                  {name}
                </a>
                : {reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
