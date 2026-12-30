import { IMPORT_CHUNK, type ImportColumn, type ImportResult, importTemplate } from "@cic/contracts";
import { Upload } from "lucide-react";
import { type ChangeEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Dialog } from "@/components/organisms/Dialog";
import { ApiError } from "@/lib/api-client";
import { downloadCsv } from "@/lib/csv/csv-download";
import { type ImportPreview, MAX_IMPORT_CHARACTERS } from "@/lib/import/read-import";
import { applyResults, countOf, type TrackedRow, trackRows } from "@/lib/import/tracked-rows";

const SHOWN_ISSUES = 100;

type Phase = "idle" | "reading" | "checking" | "saving";
type Dataset<Row> = { selection: object; name: string; rows: TrackedRow<Row>[] };

type ImportWizardProps<Row> = {
  title: string;
  description: string;
  itemLabel: string;
  templateFilename: string;
  columns: readonly ImportColumn[];
  preview: (source: string) => ImportPreview<Row>;
  write: {
    isCurrent: () => boolean;
    send: (dryRun: boolean, rows: Row[]) => Promise<ImportResult[]>;
  };
};

/** Isi berkas hanya hidup di dialog. Adapter fitur menjaga sesi dan hak tulis. */
export function ImportWizardButton({ dialog }: { dialog: (onClose: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Upload aria-hidden="true" className="size-4" />
        Impor CSV
      </Button>
      {open && dialog(() => setOpen(false))}
    </>
  );
}

export function ImportWizard<Row>({
  title,
  description,
  itemLabel,
  templateFilename,
  columns,
  preview,
  write,
  onClose,
}: ImportWizardProps<Row> & { onClose: () => void }) {
  const [dataset, setDataset] = useState<Dataset<Row> | null>(null);
  const [fileProblems, setFileProblems] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * Pemilihan berkas yang berlaku. Berkas baru menggantinya, dan menutup dialog mengosongkannya;
   * jawaban atau bacaan milik pemilihan lain diabaikan. Ref, bukan state, supaya kejadian yang
   * datang sebelum layar digambar ulang pun memakai nilai terbaru.
   */
  const selected = useRef<object | null>(null);
  const saving = useRef(false);
  const stop = useRef(false);
  useEffect(() => {
    return () => {
      selected.current = null;
    };
  }, []);

  /** Mengirim potongan satu per satu; hasil setiap potongan langsung tercatat di layar. */
  async function send(dryRun: boolean, { selection, name, rows }: Dataset<Row>) {
    const isCurrent = () => selected.current === selection && write.isCurrent();
    if (!isCurrent() || saving.current) return;
    saving.current = !dryRun;
    stop.current = false;
    setPhase(dryRun ? "checking" : "saving");
    setError(null);
    let current = rows;
    const wanted = rows.filter((row) => row.status === (dryRun ? "unchecked" : "ready"));
    let problem: string | null = null;
    try {
      for (let start = 0; start < wanted.length; start += IMPORT_CHUNK) {
        if (stop.current) break;
        const sent = wanted.slice(start, start + IMPORT_CHUNK);
        const data = sent.flatMap((row) => (row.data === null ? [] : [row.data]));
        const results = await write.send(dryRun, data);
        if (!isCurrent()) return;
        if (results.length !== sent.length)
          throw new ApiError("Jumlah hasil impor tidak sesuai. Coba lagi.", 502, "IMPORT_RESULT");
        current = applyResults(current, sent, results, columns);
        setDataset({ selection, name, rows: current });
      }
    } catch (cause) {
      problem = cause instanceof ApiError ? cause.message : "Sambungan terputus. Coba lagi.";
    } finally {
      if (!dryRun) saving.current = false;
    }
    if (!isCurrent()) return;
    setError(problem);
    setStopping(false);
    setPhase("idle");
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    // Selama menyimpan, berkas tidak bisa diganti: hasil yang sedang masuk harus tetap terlihat.
    if (!file || saving.current) return;
    const selection = {};
    selected.current = selection;
    setDataset(null);
    setError(null);
    setFileProblems([]);
    const fail = (problems: string[]) => {
      setFileProblems(problems);
      setPhase("idle");
    };
    // Satu karakter UTF-8 paling banyak empat byte, jadi berkas sebesar ini pasti melewati batas.
    if (file.size > MAX_IMPORT_CHARACTERS * 4)
      return fail(["Berkas terlalu besar. Bagi menjadi beberapa berkas."]);
    setPhase("reading");
    const text = await file.text().catch(() => null);
    // Berkas lain bisa dipilih, atau dialog ditutup, selagi berkas ini dibaca.
    if (selected.current !== selection || !write.isCurrent()) return;
    if (text === null) return fail(["Berkas tidak bisa dibaca. Pilih berkasnya lagi."]);
    const parsed = preview(text);
    if (!parsed.ok)
      return fail(
        parsed.problems.map(({ line, message }) => (line ? `Baris ${line}: ${message}` : message)),
      );
    const next = { selection, name: file.name, rows: trackRows(parsed.rows) };
    setDataset(next);
    await send(true, next);
  }

  /** Saat menyimpan, menutup berarti berhenti sesudah potongan ini, supaya hasilnya tetap terlihat. */
  function close() {
    if (!saving.current) return onClose();
    stop.current = true;
    setStopping(true);
  }

  const rows = dataset?.rows ?? [];
  const busy = phase !== "idle";
  const ready = countOf(rows, "ready");
  const unchecked = countOf(rows, "unchecked");
  const imported = rows.filter((row) => row.status === "imported");
  const saved = imported.length;
  const failed = rows.filter((row) => row.status === "failed");
  const existing = rows.filter((row) => row.status === "exists" && !needsReview(row));
  const archived = rows.filter((row) => row.status === "archived" && !needsReview(row));
  const review = rows.filter(needsReview);

  return (
    <Dialog title={title} onClose={close}>
      <p className="mb-3 text-sm text-ink-soft">{description}</p>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="file"
          accept=".csv,text/csv"
          aria-label="Berkas CSV"
          disabled={phase === "saving"}
          // Dikosongkan supaya berkas yang sama bisa dipilih lagi setelah diperbaiki.
          onClick={(event) => {
            event.currentTarget.value = "";
          }}
          onChange={choose}
          className="min-w-0 max-w-full flex-1 text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-control file:border file:border-line file:bg-surface file:px-4 file:font-medium"
        />
        <Button
          variant="secondary"
          onClick={() => downloadCsv(importTemplate(columns), templateFilename)}
        >
          Unduh template
        </Button>
      </div>

      {fileProblems.length > 0 && (
        <ul role="alert" className="mb-3 grid gap-1 text-sm text-danger">
          {fileProblems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {error}
          {saved > 0 && " Baris yang sudah masuk tetap tersimpan."}
        </p>
      )}
      {phase === "reading" && (
        <p role="status" className="mb-3 text-sm">
          Membaca berkas…
        </p>
      )}
      {dataset && (
        <p role="status" className="mb-3 text-sm wrap-anywhere">
          <strong>{dataset.name}:</strong>{" "}
          {phase === "checking" && `Memeriksa ${rows.length} baris… `}
          {phase === "saving" && (stopping ? "Berhenti setelah potongan ini… " : "Menyimpan… ")}
          <Summary rows={rows} />
        </p>
      )}
      <SkippedRows rows={existing} message="Data sudah ada dan dilewati: baris" />
      <SkippedRows rows={archived} message="Data terarsip tidak dipulihkan oleh impor: baris" />
      {ready > 0 && (
        <details className="mb-3 text-sm">
          <summary className="cursor-pointer font-medium">Pratinjau baris siap impor</summary>
          <ul className="max-h-60 overflow-y-auto">
            {rows
              .filter(({ status }) => status === "ready")
              .map(({ line }) => (
                <li key={line}>Baris {line}: siap diimpor</li>
              ))}
          </ul>
        </details>
      )}
      {saved > 0 && (
        <details className="mb-3 text-sm">
          <summary className="cursor-pointer font-medium">Laporan hasil impor</summary>
          <ul className="max-h-60 overflow-y-auto">
            {imported.map(({ line, code }) => (
              <li key={line}>
                Baris {line}: {code || "masuk"}
              </li>
            ))}
          </ul>
        </details>
      )}
      <RowReasons label="Baris yang dilewati dan perlu dicek" rows={review} />
      <RowReasons label="Baris yang perlu diperbaiki" rows={failed} />

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={close} disabled={stopping}>
          {phase === "saving" ? "Hentikan" : "Tutup"}
        </Button>
        {dataset && !busy && unchecked > 0 && (
          <Button onClick={() => send(true, dataset)}>Periksa lagi</Button>
        )}
        {dataset && ready > 0 && unchecked === 0 && phase !== "checking" && (
          <Button disabled={busy} onClick={() => send(false, dataset)}>
            Impor {ready} {itemLabel}
          </Button>
        )}
      </div>
    </Dialog>
  );
}

/**
 * Server melewati baris ini dengan alasan, misalnya kemungkinan duplikat: belum pasti datanya sama,
 * jadi tidak boleh disebut "sudah ada". Tanpa alasan berarti kesamaannya sudah dipastikan server.
 */
const needsReview = ({ status, issues }: TrackedRow<unknown>) =>
  (status === "exists" || status === "archived") && issues.length > 0;

/** Nomor baris beserta alasannya dari server. Isi berkas tidak ikut ditampilkan. */
function RowReasons({ label, rows }: { label: string; rows: readonly TrackedRow<unknown>[] }) {
  if (rows.length === 0) return null;
  return (
    <section aria-label={label} className="mb-3">
      <h3 className="mb-1 text-sm font-medium">{label}</h3>
      <ul className="max-h-60 overflow-y-auto rounded-control border border-line text-sm">
        {rows.slice(0, SHOWN_ISSUES).map((row) => (
          <li key={row.line} className="border-b border-line px-3 py-2 last:border-b-0">
            <strong>Baris {row.line}</strong>
            {row.code && ` · data pembanding ${row.code}`}
            {row.status === "archived" && " (terarsip)"}
            {row.issues.map(({ column, message }) => (
              <span key={`${column} ${message}`} className="block text-ink-soft">
                {column ? `${column}: ` : ""}
                {message}
              </span>
            ))}
          </li>
        ))}
      </ul>
      {rows.length > SHOWN_ISSUES && (
        <p className="mt-2 text-sm text-ink-soft">
          Menampilkan {SHOWN_ISSUES} dari {rows.length} baris.
        </p>
      )}
    </section>
  );
}

function SkippedRows({ rows, message }: { rows: readonly TrackedRow<unknown>[]; message: string }) {
  if (rows.length === 0) return null;
  return (
    <p className="mb-3 text-sm text-ink-soft">
      {message}{" "}
      {rows
        .slice(0, SHOWN_ISSUES)
        .map(({ line }) => line)
        .join(", ")}
      {rows.length > SHOWN_ISSUES && ` dan ${rows.length - SHOWN_ISSUES} lainnya`}.
    </p>
  );
}

function Summary({ rows: all }: { rows: readonly TrackedRow<unknown>[] }) {
  const rows = all.filter((row) => !needsReview(row));
  const parts = [
    [countOf(rows, "imported"), "masuk"],
    [countOf(rows, "ready"), "siap diimpor"],
    [countOf(rows, "exists"), "sudah ada"],
    [countOf(rows, "archived"), "terarsip"],
    [all.length - rows.length, "dilewati, perlu dicek"],
    [countOf(rows, "failed"), "perlu diperbaiki"],
    [countOf(rows, "unchecked"), "belum diperiksa"],
  ] as const;
  return parts
    .filter(([count]) => count > 0)
    .map(([count, label]) => `${count} ${label}`)
    .join(", ");
}
