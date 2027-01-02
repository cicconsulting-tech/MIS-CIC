import { type ReactNode, useId } from "react";

export type FieldProps = {
  label: string;
  error?: string | undefined;
  hint?: string;
  required?: boolean | undefined;
};

/** Label, isian, dan teks bantuan atau galat yang saling terhubung. Internal untuk family ini. */
export function Field({
  label,
  error,
  hint,
  required,
  children,
}: FieldProps & {
  children: (props: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby": string;
  }) => ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-medium">
        {label}
        {required && <span aria-hidden="true" className="ml-1 text-danger after:content-['*']" />}
      </label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": `${id}-note` })}
      <p id={`${id}-note`} className={`mt-1 text-sm ${error ? "text-danger" : "text-ink-soft"}`}>
        {error ?? hint}
      </p>
    </div>
  );
}
