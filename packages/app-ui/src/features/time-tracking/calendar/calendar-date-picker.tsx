import { useAtom, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Calendar } from "@recount/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@recount/ui/popover";
import { $color, $fontSize } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { useState } from "react";

import { calendarDayCountAtom } from "#atoms/settings.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { startOfDayInZone, weekdayIndex } from "#lib/utils/date-time.ts";

import { calendarSelectionAtom } from "./calendar-state.ts";
import { getCalendarDays } from "./layout/calendar-time-scale.ts";

const styles = stylex.create({
  trigger: {
    color: $color.foreground,
    fontSize: $fontSize.sm,
  },
  popoverContent: {
    minWidth: null,
  },
});

export function CalendarDatePicker() {
  const [{ focusedDay }, setSelection] = useAtom(calendarSelectionAtom);
  const { weekStartsOn } = useQuerySuspense(getUserPreferencesQuery);
  const dayCount = useAtomValue(calendarDayCountAtom);
  const [isOpen, setIsOpen] = useState(false);

  const visibleDates = getCalendarDays(focusedDay, dayCount, weekStartsOn).map(
    DateTime.toDate
  );

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <h1>
        <PopoverTrigger
          render={
            <Button size="sm" variant="ghost" xstyle={styles.trigger}>
              {DateTime.format(focusedDay, {
                month: "short",
                year: "2-digit",
              })}
            </Button>
          }
        />
      </h1>
      <PopoverContent align="start" xstyle={styles.popoverContent}>
        <Calendar
          autoFocus
          mode="range"
          selected={{ from: visibleDates[0], to: visibleDates.at(-1) }}
          defaultMonth={DateTime.toDate(focusedDay)}
          timeZone={DateTime.zoneToString(focusedDay.zone)}
          weekStartsOn={weekdayIndex[weekStartsOn]}
          onSelect={(_range, date) => {
            setSelection((current) => ({
              ...current,
              focusedDay: startOfDayInZone(
                DateTime.makeUnsafe(date),
                current.focusedDay.zone
              ),
            }));
            setIsOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
