import { type LandingHeroText, type LandingSettings, landingHeroSchema } from "@cic/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/atoms/Button";
import { TextAreaField, TextField } from "@/components/molecules/FormField";
import { Panel } from "@/components/molecules/Panel";
import { useToast } from "@/components/molecules/Toast";
import { applyServerErrors } from "@/lib/form-errors";
import { defaultHeroText } from "@/lib/landing-hero";
import { ACTOR_MISMATCH_MESSAGE, isActorMismatch } from "@/session/private-data";
import { useSaveLanding } from "../../api";

const changedAt = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

/**
 * Dipasang ulang dengan `key` versinya. Bila orang lain menyimpan lebih dulu, isian ini tidak
 * dibuang: pesannya tampil, dan teksnya masih bisa disalin.
 */
export function HeroTextForm({ settings }: { settings: LandingSettings }) {
  const save = useSaveLanding();
  const toast = useToast();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<LandingHeroText>({
    resolver: zodResolver(landingHeroSchema),
    defaultValues: settings.hero ?? defaultHeroText,
  });
  const { errors, isDirty } = form.formState;

  const submit = form.handleSubmit(async (hero) => {
    setProblem(null);
    try {
      await save.mutateAsync({ hero, version: settings.version });
      if (save.isCurrent()) toast("Teks halaman depan disimpan.");
    } catch (error) {
      if (isActorMismatch(error)) toast(ACTOR_MISMATCH_MESSAGE, { forAnyOwner: true });
      else setProblem(applyServerErrors(form, error));
    }
  });

  return (
    <div className="max-w-3xl">
      <Panel title="Bagian utama">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <TextField
            label="Label kecil"
            maxLength={60}
            hint="Tampil di atas judul."
            error={errors.label?.message}
            {...form.register("label")}
          />
          <TextField
            label="Judul"
            maxLength={80}
            error={errors.title?.message}
            {...form.register("title")}
          />
          <TextField
            label="Penutup judul"
            maxLength={60}
            hint="Lanjutan judul yang tampil berwarna."
            error={errors.highlight?.message}
            {...form.register("highlight")}
          />
          <TextAreaField
            label="Kalimat pembuka"
            maxLength={320}
            hint="Satu paragraf, paling banyak 320 huruf."
            error={errors.lead?.message}
            {...form.register("lead")}
          />
          <TextField
            label="Teks tombol"
            maxLength={40}
            hint="Tombolnya tetap menuju bagian Layanan."
            error={errors.primaryLabel?.message}
            {...form.register("primaryLabel")}
          />
          {problem && (
            <p role="alert" className="text-danger">
              {problem}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" busy={save.isPending} disabled={!isDirty}>
              Simpan
            </Button>
            <Button
              variant="secondary"
              disabled={save.isPending}
              onClick={() => {
                for (const name of Object.keys(defaultHeroText) as (keyof LandingHeroText)[])
                  form.setValue(name, defaultHeroText[name], {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
              }}
            >
              Isi dengan teks bawaan
            </Button>
          </div>
        </form>
        <p className="mt-4 text-sm text-ink-soft">
          {settings.lastChange
            ? `Terakhir diubah ${settings.lastChange.by}, ${changedAt.format(new Date(settings.lastChange.at))} WIB.`
            : "Belum pernah diubah. Halaman depan memakai teks bawaan."}
        </p>
      </Panel>
    </div>
  );
}
