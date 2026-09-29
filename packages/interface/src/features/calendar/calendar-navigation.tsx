import { useAtom, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";

import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { isSameDayInZone, startOfDayInZone } from "#lib/utils/date-time.ts";

import { selectedCalendarDayZonedAtom } from "./calendar-state.ts";

export function CalendarNavigation() {
  const nowUtc = useAtomValue(nowUtcMinuteAtom);

  const [selectedDayZoned, setSelectedDayZoned] = useAtom(
    selectedCalendarDayZonedAtom
  );

  return (
    <div {...stylex.props(styles.container)}>
      <Button
        aria-label="Previous day"
        size="icon-sm"
        variant="ghost"
        onClick={() => {
          setSelectedDayZoned(DateTime.add(selectedDayZoned, { days: -1 }));
        }}
      >
        <Icons.ChevronLeft />
      </Button>
      <Button
        aria-label="Next day"
        size="icon-sm"
        variant="ghost"
        onClick={() => {
          setSelectedDayZoned(DateTime.add(selectedDayZoned, { days: 1 }));
        }}
      >
        <Icons.ChevronRight />
      </Button>
      {isSameDayInZone(
        nowUtc,
        selectedDayZoned,
        selectedDayZoned.zone
      ) ? null : (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setSelectedDayZoned(
              startOfDayInZone(nowUtc, selectedDayZoned.zone)
            );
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
    flexDirection: "row",
  },
});
