type Entry = {
  id: string;
  /** Nama tahapnya. Null berarti catatan pertama. */
  from: string | null;
  to: string;
  /** Null bila dipindahkan sistem. */
  changedBy: string | null;
  changedAt: string;
  reason?: string | null | undefined;
};

const time = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

/** Riwayat perpindahan, terbaru lebih dulu. Alasannya hanya ada bila server mengirimnya. */
export function StageHistory({ history }: { history: readonly Entry[] }) {
  return (
    <ol className="grid gap-3">
      {history.map(({ id, from, to, changedBy, changedAt, reason }) => (
        <li key={id} className="border-l-2 border-line pl-3">
          <p className="font-medium break-words">{from ? `${from} → ${to}` : `Mulai di ${to}`}</p>
          <p className="text-small text-ink-soft">
            {time.format(new Date(changedAt))}
            {changedBy && ` oleh ${changedBy}`}
          </p>
          {reason && <p className="mt-1 whitespace-pre-line break-words">{reason}</p>}
        </li>
      ))}
    </ol>
  );
}
