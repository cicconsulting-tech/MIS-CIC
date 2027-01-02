import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { dayAfter, formatDay, todayInWib } from "@/lib/calendar-day";

const weekdays = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
const monthLabel = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const monthOf = (day: string) => `${day.slice(0, 7)}-01`;

function nextMonth(month: string, offset: number) {
  const date = new Date(`${month}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 10);
}

function weeksOf(month: string) {
  const first = new Date(`${month}T00:00:00Z`);
  const blanks = (first.getUTCDay() + 6) % 7;
  const days: (string | null)[] = Array.from({ length: blanks }, () => null);
  const until = nextMonth(month, 1);
  for (let date = month; date < until; date = dayAfter(date)) days.push(date);
  const weeks = [];
  for (let index = 0; index < days.length; index += 7) weeks.push(days.slice(index, index + 7));
  return weeks;
}

type Props = {
  label: string;
  dates: readonly { startsOn: string; endsOn: string }[];
  children: (selectedDay: string | null) => ReactNode;
};

/** Pilihan tanggal untuk daftar yang sudah dimuat oleh layar pemiliknya. */
export function DateCalendar({ label, dates, children }: Props) {
  const today = todayInWib();
  const [month, setMonth] = useState(() => monthOf(today));
  const [isCalendar, setIsCalendar] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const caption = monthLabel.format(new Date(`${month}T00:00:00Z`));

  function changeMonth(offset: number) {
    setMonth(nextMonth(month, offset));
    setSelected(null);
  }

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        aria-expanded={isCalendar}
        onClick={() => {
          setIsCalendar(!isCalendar);
          setSelected(null);
        }}
      >
        {isCalendar ? "Tutup kalender" : "Lihat kalender"}
      </Button>
      {isCalendar && (
        <div className="my-3 max-w-md rounded-card border border-line p-2">
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="secondary"
              size="sm"
              aria-label="Bulan sebelumnya"
              disabled={month <= monthOf(today)}
              onClick={() => changeMonth(-1)}
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
            </Button>
            <p aria-live="polite" className="font-semibold">
              {caption}
            </p>
            <Button
              variant="secondary"
              size="sm"
              aria-label="Bulan berikutnya"
              onClick={() => changeMonth(1)}
            >
              <ChevronRight aria-hidden="true" className="size-4" />
            </Button>
          </div>
          <table className="mt-2 w-full table-fixed text-center text-sm">
            <caption className="sr-only">
              {label} · {caption} (WIB)
            </caption>
            <thead>
              <tr>
                {weekdays.map((day) => (
                  <th scope="col" key={day} aria-label={day} className="py-2 text-ink-soft">
                    {day.slice(0, 3)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeksOf(month).map((week) => (
                <tr key={week.find((day) => day !== null)}>
                  {week.map((day, column) => {
                    if (!day) return <td key={weekdays[column]} />;
                    const isPast = day < today;
                    const marked =
                      !isPast &&
                      dates.some(({ startsOn, endsOn }) => startsOn <= day && day <= endsOn);
                    const isSelected = selected === day;
                    return (
                      <td key={day}>
                        <button
                          type="button"
                          className={`min-h-11 w-full rounded-control enabled:hover:bg-canvas focus-visible:outline-2 disabled:text-ink-soft desktop:min-h-10 ${isSelected ? "bg-accent-soft font-semibold text-accent-ink" : ""}`}
                          aria-label={`${formatDay(day)}${marked ? ", ada kegiatan" : ""}`}
                          aria-current={day === today ? "date" : undefined}
                          aria-pressed={isSelected}
                          disabled={isPast}
                          onClick={() => setSelected(isSelected ? null : day)}
                        >
                          {Number(day.slice(-2))}
                          <span aria-hidden="true" className="block h-2">
                            {marked && (
                              <span className="mx-auto block size-1.5 rounded-full bg-accent" />
                            )}
                          </span>
                        </button>
                      </td>
                    );
                  })}
                  {week.length < 7 && <td colSpan={7 - week.length} />}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && <p className="mt-3 font-medium">Kegiatan pada {formatDay(selected)}</p>}
      {children(selected)}
    </>
  );
}
