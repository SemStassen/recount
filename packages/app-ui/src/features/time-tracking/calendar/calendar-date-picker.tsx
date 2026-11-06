import { useAtom } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Calendar } from "@recount/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@recount/ui/popover";
import { $color, $fontSize } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { useState } from "react";

import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { startOfDayInZone, weekdayIndex } from "#lib/utils/date-time.ts";

import { calendarSelectionAtom } from "./calendar-state.ts";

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
  const [isOpen, setIsOpen] = useState(false);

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
          mode="single"
          required
          selected={DateTime.toDate(focusedDay)}
          defaultMonth={DateTime.toDate(focusedDay)}
          timeZone={DateTime.zoneToString(focusedDay.zone)}
          weekStartsOn={weekdayIndex[weekStartsOn]}
          onSelect={(date) => {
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
