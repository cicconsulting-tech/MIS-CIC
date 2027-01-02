import type { ComponentProps } from "react";
import { Input } from "@/components/atoms/Input";
import { Field, type FieldProps } from "./FormField";

/** Pakai bersama react-hook-form: `<TextField label="Nama" {...form.register("name")} />`. */
export function TextField({
  label,
  error,
  hint,
  required,
  ...input
}: FieldProps & ComponentProps<"input">) {
  return (
    <Field label={label} error={error} required={required} {...(hint ? { hint } : {})}>
      {(shared) => <Input className="w-full" required={required} {...shared} {...input} />}
    </Field>
  );
}
