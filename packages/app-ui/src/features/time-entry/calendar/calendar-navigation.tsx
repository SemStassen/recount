import { useAtom, useAtomValue } from "@effect/atom-react";
import { plural } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import * as stylex from "@stylexjs/stylex";

import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { calendarDayCountAtom } from "#atoms/device-settings.ts";
import {
  addCalendarDays,
  isSameDayInZone,
  startOfDayInZone,
} from "#lib/date-time.ts";

import { calendarSelectionAtom } from "../calendar-state.ts";

const styles = stylex.create({
  container: {
    display: "flex",
  },
});

export function CalendarNavigation() {
  const [{ focusedDay }, setSelection] = useAtom(calendarSelectionAtom);
  const dayCount = useAtomValue(calendarDayCountAtom);
  const nowUtc = useAtomValue(nowUtcMinuteAtom);
  const isToday = isSameDayInZone(nowUtc, focusedDay, focusedDay.zone);
  const stepLabel = plural(dayCount, { one: "day", other: `${dayCount} days` });

  return (
    <div {...stylex.props(styles.container)}>
      <Button
        aria-label={`Previous ${stepLabel}`}
        size="icon-sm"
        variant="ghost"
        onClick={() => {
          setSelection((current) => ({
            ...current,
            focusedDay: addCalendarDays(current.focusedDay, -dayCount),
          }));
        }}
      >
        <Icons.ChevronLeft />
      </Button>
      <Button
        aria-label={`Next ${stepLabel}`}
        size="icon-sm"
        variant="ghost"
        onClick={() => {
          setSelection((current) => ({
            ...current,
            focusedDay: addCalendarDays(current.focusedDay, dayCount),
          }));
        }}
      >
        <Icons.ChevronRight />
      </Button>
      {isToday ? null : (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setSelection((current) => ({
              ...current,
              focusedDay: startOfDayInZone(nowUtc, current.focusedDay.zone),
            }));
          }}
        >
          Today
        </Button>
      )}
    </div>
  );
}
