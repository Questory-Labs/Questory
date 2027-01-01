import type { ProfileDay } from "@questorylabs/shared";
import { plural, SOCIAL_COLOR } from "@/lib/social";

const DAYS = 7;
const WEEKS = 53;
const CELL = 14;
const DAY_MS = 86_400_000;
const RADIUS = { 1: 2.4, 2: 3.6, 3: 4.9, 4: 6.2 } as const;
const EMPTY_RADIUS = 1.1;

export const yearCells = (days: ProfileDay[], now: Date) => {
  const byDate = new Map(days.map((day) => [day.date, day]));
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const count = (WEEKS - 1) * DAYS + now.getUTCDay() + 1;
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(today - (count - 1 - index) * DAY_MS).toISOString().slice(0, 10);
    return { date, index, day: byDate.get(date) ?? null };
  });
};

export const YearDots = ({ days, now = new Date() }: { days: ProfileDay[]; now?: Date }) => {
  const cells = yearCells(days, now);
  const active = cells.filter((cell) => cell.day).length;
  if (!active) return null;
  return (
    <figure className="m-0">
      <div className="overflow-x-auto [direction:rtl]">
        <svg
          viewBox={`0 0 ${WEEKS * CELL} ${DAYS * CELL}`}
          role="img"
          aria-label={`Active on ${plural(active, "day", "days")} in the past year`}
          className="block w-full min-w-[720px]"
        >
          {cells.map(({ date, index, day }) => (
            <circle
              key={date}
              cx={Math.floor(index / DAYS) * CELL + CELL / 2}
              cy={(index % DAYS) * CELL + CELL / 2}
              r={day ? RADIUS[day.level as keyof typeof RADIUS] : EMPTY_RADIUS}
              fill={day ? SOCIAL_COLOR[day.domain] : "#3a3a40"}
            />
          ))}
        </svg>
      </div>
      <figcaption className="mt-2.5 flex justify-between gap-4 text-sm text-[var(--muted)]">
        <span>Past year, one dot a day</span>
        <span>Bigger means more time</span>
      </figcaption>
    </figure>
  );
};
