import { useAtom, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import * as stylex from "@stylexjs/stylex";

import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import {
  addCalendarDays,
  isSameDayInZone,
  startOfDayInZone,
} from "#lib/utils/date-time.ts";

import { calendarSelectionAtom } from "./calendar-state.ts";

export function CalendarNavigation() {
  const [{ focusedDay, view }, setSelection] = useAtom(calendarSelectionAtom);
  const nowUtc = useAtomValue(nowUtcMinuteAtom);
  const isToday = isSameDayInZone(nowUtc, focusedDay, focusedDay.zone);

  return (
    <div {...stylex.props(styles.container)}>
      <Button
        aria-label={`Previous ${view}`}
        size="icon-sm"
        variant="ghost"
        onClick={() => {
          setSelection((current) => ({
            ...current,
            focusedDay: addCalendarDays(
              current.focusedDay,
              current.view === "week" ? -7 : -1
            ),
          }));
        }}
      >
        <Icons.ChevronLeft />
      </Button>
      <Button
        aria-label={`Next ${view}`}
        size="icon-sm"
        variant="ghost"
        onClick={() => {
          setSelection((current) => ({
            ...current,
            focusedDay: addCalendarDays(
              current.focusedDay,
              current.view === "week" ? 7 : 1
            ),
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

const styles = stylex.create({
  container: {
    display: "flex",
  },
});
