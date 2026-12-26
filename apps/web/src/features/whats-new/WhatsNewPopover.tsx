import { Megaphone } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { ReleaseNote } from "./release-notes";

type Props = {
  notes: readonly (ReleaseNote & { unread: boolean })[];
  onMarkAllRead: () => void;
};

const dateFormatter = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });

export function WhatsNewPopover({ notes, onMarkAllRead }: Props) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const id = useId();
  const unread = notes.some((note) => note.unread);

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    function closeOutside(event: Event) {
      if (event.target instanceof Node && !wrapper.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !wrapper.current?.contains(document.activeElement)) return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }

    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [open]);

  return (
    <div ref={wrapper}>
      <button
        ref={trigger}
        type="button"
        aria-label={unread ? "What's New, ada pembaruan belum dibaca" : "What's New"}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className="relative grid min-h-11 min-w-11 cursor-pointer place-items-center rounded-full text-brand hover:bg-brand-soft"
        onClick={() => setOpen((value) => !value)}
      >
        <Megaphone aria-hidden="true" className="size-5" />
        {unread && (
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 size-2.5 rounded-full border border-surface bg-accent"
          />
        )}
      </button>
      {open && (
        <section
          id={id}
          ref={panel}
          aria-labelledby={`${id}-title`}
          tabIndex={-1}
          className="absolute inset-x-3 top-full z-20 mt-2 max-h-[min(26rem,calc(100dvh-9rem))] overflow-y-auto overscroll-contain rounded-card border border-line bg-surface p-4 shadow-float desktop:right-8 desktop:left-auto desktop:w-96"
        >
          <h2 id={`${id}-title`} className="font-display text-base font-bold text-brand">
            What's New
          </h2>
          {notes.length > 0 ? (
            <>
              <button
                type="button"
                aria-disabled={!unread}
                className="min-h-11 rounded-control text-left text-small font-semibold text-brand aria-disabled:text-ink-soft"
                onClick={unread ? onMarkAllRead : undefined}
              >
                Tandai semua sudah dibaca
              </button>
              <ul className="divide-y divide-line border-t border-line">
                {notes.map((note) => (
                  <li key={note.id} className="py-3">
                    <p className="flex flex-wrap items-center gap-x-2 text-small text-ink-soft">
                      <time dateTime={note.releasedOn}>
                        {dateFormatter.format(new Date(note.releasedOn))}
                      </time>
                      <span>{note.category}</span>
                      {note.unread && (
                        <span className="font-semibold text-accent-ink">Belum dibaca</span>
                      )}
                    </p>
                    <h3 className="mt-1 font-semibold">{note.title}</h3>
                    <p className="mt-1 text-small text-ink-soft">{note.description}</p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-2 text-small text-ink-soft">Belum ada pembaruan.</p>
          )}
        </section>
      )}
    </div>
  );
}
