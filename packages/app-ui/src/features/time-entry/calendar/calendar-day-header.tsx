import { useAtomValue } from "@effect/atom-react";
import type { TimeEntry } from "@recount/domain/time-entry";
import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
  $radius,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { Suspense } from "react";

import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { isSameDayInZone } from "#lib/date-time.ts";

import { AgentSessionsTrigger } from "../agent-activity/agent-sessions-trigger.tsx";

interface CalendarDayHeaderProps {
  readonly day: DateTime.Zoned;
  readonly timeEntries: ReadonlyArray<TimeEntry>;
}

const styles = stylex.create({
  root: {
    flex: "1",
    gap: $spacing[1.5],
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
  },
  heading: {
    gap: $spacing[1],
    alignItems: "center",
    color: $color.mutedForeground,
    display: "flex",
    fontSize: $fontSize.sm,
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.medium,
  },
  weekdayIsToday: { color: $color.foreground },
  dayNumber: {
    borderRadius: $radius.sm,
    paddingInline: $spacing[0.5],
  },
  dayNumberIsToday: {
    backgroundColor: $color.primary,
    color: $color.primaryForeground,
  },
});

export function CalendarDayHeader({
  day,
  timeEntries,
}: CalendarDayHeaderProps) {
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
      <Suspense fallback={null}>
        <AgentSessionsTrigger day={day} timeEntries={timeEntries} />
      </Suspense>
    </div>
  );
}
