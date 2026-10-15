import { useAtomValue } from "@effect/atom-react";
import {
  $color,
  $fontFamily,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";

import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { isSameDayInZone } from "#lib/utils/date-time.ts";

interface CalendarDayHeader {
  readonly day: DateTime.Zoned;
}

export function CalendarDayHeader({ day }: CalendarDayHeader) {
  const nowUtc = useAtomValue(nowUtcMinuteAtom);
  const isToday = isSameDayInZone(nowUtc, day, day.zone);

  return (
    <div {...stylex.props(styles.root)}>
      <h2 {...stylex.props(styles.heading)}>
        <span {...stylex.props(isToday && styles.weekdayIsToday)}>
          {DateTime.format(day, { weekday: "short" })}
        </span>
        <span
          {...stylex.props(
            styles.dayNumber,
            isToday && styles.dayNumberIsToday
          )}
        >
          {DateTime.format(day, { day: "numeric" })}
        </span>
      </h2>
    </div>
  );
}

const styles = stylex.create({
  root: {
    flex: 1,
    alignItems: "center",
    display: "flex",
    justifyContent: "center",
    minHeight: 36,
  },
  heading: {
    gap: $spacing[1],
    alignItems: "center",
    color: $color.mutedForeground,
    display: "flex",
    fontFamily: $fontFamily.monospace,
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
  weekdayIsToday: { color: $color.foreground },
  dayNumber: {
    borderRadius: "4px",
    paddingInline: $spacing[0.5],
  },
  dayNumberIsToday: {
    backgroundColor: $color.primary,
    color: $color.primaryForeground,
  },
});
