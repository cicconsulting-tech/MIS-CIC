import { type CreateProject, createProjectSchema } from "@cic/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { type Resolver, useForm } from "react-hook-form";
import { Button } from "@/components/atoms/Button";
import type { Choice } from "@/components/atoms/Select";
import { FieldRow, TextField } from "@/components/molecules/FormField";
import { useToast } from "@/components/molecules/Toast";
import { Dialog, DialogActions } from "@/components/organisms/Dialog";
import { applyServerErrors } from "@/lib/form-errors";
import { useIsOpen } from "@/lib/use-is-open";
import { ACTOR_MISMATCH_MESSAGE, isActorMismatch } from "@/session/private-data";
import { type ClientChoice, useCreateProject, useProjectClients } from "../../api";
import { ConsultantPicker } from "../ConsultantPicker";
import { OptionPicker } from "../OptionPicker";
import { type TeamMember, TeamPicker } from "../TeamPicker";

const orNull = { setValueAs: (value: string | null) => value || null };

/** Pasang dengan `key` pengguna dan izinnya. */
export function ProjectForm({
  clientCode,
  onClose,
  onCreated,
}: {
  /** Kode klien bila formulirnya dibuka dari rincian klien; kosong bila tidak. */
  clientCode: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [clientSearch, setClientSearch] = useState(clientCode);
  const [client, setClient] = useState<Choice | null>(null);
  const [lead, setLead] = useState<Choice | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const clients = useProjectClients(clientSearch);
  const create = useCreateProject();
  const toast = useToast();
  const isOpen = useIsOpen();
  const form = useForm<CreateProject>({
    // Bawaan di bawah selalu lengkap, jadi bentuk isiannya sama dengan hasilnya.
    resolver: zodResolver(createProjectSchema) as Resolver<CreateProject>,
    defaultValues: {
      // Satu untuk seluruh umur formulir, jadi mencoba lagi tidak membuat proyek kedua.
      requestId: crypto.randomUUID(),
      type: "assessment",
      clientId: "",
      name: "",
      startsOn: null,
      targetEndsOn: null,
      leadUserId: "",
      members: [],
    },
  });
  const { errors } = form.formState;

  function chooseClient(choice: Choice | null) {
    setClient(choice);
    form.setValue("clientId", choice?.value ?? "");
    form.clearErrors("clientId");
  }
  // Klien yang dibawa dari rinciannya dipilihkan sekali; sesudah itu pilihan pengguna yang berlaku.
  const suggested = useRef(false);
  const match = clients.data?.choices.find(({ code }: ClientChoice) => code === clientCode);
  useEffect(() => {
    if (!match || suggested.current) return;
    suggested.current = true;
    setClient(match);
    form.setValue("clientId", match.value);
  }, [match, form]);

  const submit = form.handleSubmit(async (input) => {
    setProblem(null);
    try {
      const { data } = await create.mutateAsync(input);
      if (!create.isCurrent()) return;
      toast(`Proyek ${data.code} dibuat.`);
      if (isOpen.current) onCreated(data.id);
    } catch (error) {
      if (isActorMismatch(error)) toast(ACTOR_MISMATCH_MESSAGE, { forAnyOwner: true });
      else if (create.isCurrent()) setProblem(applyServerErrors(form, error));
    }
  });

  return (
    <Dialog title="Buat proyek pra-assessment" onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-3">
        <OptionPicker
          label="Klien"
          searchLabel="Cari klien yang Layak"
          hint="Hanya klien Layak yang masih berjalan."
          options={clients}
          search={clientSearch}
          onSearch={setClientSearch}
          value={client}
          onChange={chooseClient}
          error={errors.clientId && (errors.clientId.message ?? "Pilih klien.")}
        />
        <TextField
          label="Nama proyek"
          autoComplete="off"
          hint="Sebaiknya tidak memuat nama usaha klien."
          error={errors.name?.message}
          {...form.register("name")}
        />
        <ConsultantPicker
          projectRole="lead"
          label="Ketua"
          searchLabel="Cari konsultan yang bersedia"
          value={lead}
          onChange={(choice) => {
            setLead(choice);
            form.setValue("leadUserId", choice?.value ?? "");
            form.clearErrors("leadUserId");
          }}
          error={errors.leadUserId && (errors.leadUserId.message ?? "Pilih ketua.")}
        />
        <TeamPicker
          team={team}
          leadUserId={lead?.value ?? ""}
          onChange={(next) => {
            setTeam(next);
            form.setValue(
              "members",
              next.map(({ userId, role }) => ({ userId, role })),
            );
            form.clearErrors("members");
          }}
          error={errors.members?.message ?? errors.members?.root?.message}
        />
        <FieldRow>
          <TextField
            label="Tanggal mulai"
            type="date"
            error={errors.startsOn?.message}
            {...form.register("startsOn", orNull)}
          />
          <TextField
            label="Target selesai"
            type="date"
            error={errors.targetEndsOn?.message}
            {...form.register("targetEndsOn", orNull)}
          />
        </FieldRow>
        {problem && (
          <p role="alert" className="text-danger">
            {problem}
          </p>
        )}
        <DialogActions onClose={onClose}>
          <Button type="submit" busy={create.isPending}>
            Buat proyek
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
