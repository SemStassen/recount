import { useAtomValue } from "@effect/atom-react";
import {
  $color,
  $fontSize,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";

import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { calendarDayCountAtom } from "#atoms/settings.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { formatTimeWithMinutesParts } from "#lib/utils/date-time-format.ts";
import { isSameDayInZone } from "#lib/utils/date-time.ts";

import { $calendarLayer } from "./calendar-layout.stylex.ts";
import { calendarSelectionAtom, calendarScaleAtom } from "./calendar-state.ts";
import { getCalendarDays } from "./layout/calendar-time-scale.ts";

interface CalendarNowIndicatorProps {
  readonly day: DateTime.Zoned;
  readonly placement?: "time-axis" | "lane";
}

/** Current-time label on the time axis, or a line across a lane. */
export function CalendarNowIndicator({
  day,
  placement = "lane",
}: CalendarNowIndicatorProps) {
  const { focusedDay } = useAtomValue(calendarSelectionAtom);
  const dayCount = useAtomValue(calendarDayCountAtom);
  const scale = useAtomValue(calendarScaleAtom(day));
  const nowUtc = useAtomValue(nowUtcMinuteAtom);

  const { weekStartsOn, clockFormat } = useQuerySuspense(
    getUserPreferencesQuery
  );

  const isToday = isSameDayInZone(nowUtc, day, day.zone);

  const hasToday = getCalendarDays(focusedDay, dayCount, weekStartsOn).some(
    (visibleDay) => isSameDayInZone(nowUtc, visibleDay, day.zone)
  );

  if (!hasToday) {
    return null;
  }

  const { topPercent, leftPercent, widthPercent } =
    scale.getInstantPosition(nowUtc);

  if (placement === "time-axis") {
    const { clock, offset } = formatTimeWithMinutesParts(
      DateTime.setZone(nowUtc, day.zone),
      clockFormat
    );

    return (
      <div {...stylex.props(styles.root, styles.top(topPercent))}>
        <span {...stylex.props(styles.label)}>
          {clock}
          {offset != null && (
            <span {...stylex.props(styles.offset)}>{offset}</span>
          )}
        </span>
      </div>
    );
  }

  return (
    <div
      {...stylex.props(styles.root, styles.lineHeight, styles.top(topPercent))}
    >
      <span {...stylex.props(styles.line)} />
      {isToday && (
        <span
          {...stylex.props(
            styles.current,
            styles.currentPosition(leftPercent, widthPercent)
          )}
        >
          <span {...stylex.props(styles.dot)} />
        </span>
      )}
    </div>
  );
}

const styles = stylex.create({
  root: {
    insetInline: 0,
    pointerEvents: "none",
    position: "absolute",
    zIndex: $calendarLayer.nowIndicator,
  },
  lineHeight: {
    height: 1,
  },
  top: (topPercent: number) => ({ top: `${topPercent}%` }),
  line: {
    insetInline: 0,
    backgroundColor: $color.primary,
    opacity: 0.3,
    position: "absolute",
    height: 1,
  },
  current: {
    borderRadius: $radius.full,
    backgroundColor: $color.primary,
    position: "absolute",
    transform: "translateY(-50%)",
    height: 2,
    top: "50%",
  },
  currentPosition: (leftPercent: number, widthPercent: number) => ({
    left: `${leftPercent}%`,
    width: `${widthPercent}%`,
  }),
  dot: {
    borderRadius: $radius.full,
    backgroundColor: $color.primary,
    position: "absolute",
    transform: "translateY(-50%)",
    height: 8,
    left: -4,
    top: "50%",
    width: 8,
  },
  label: {
    color: $color.primary,
    fontSize: $fontSize.xs,
    fontVariantNumeric: "tabular-nums",
    position: "absolute",
    transform: "translateY(-50%)",
    whiteSpace: "nowrap",
    right: $spacing[1.5],
    top: 0,
  },
  offset: {
    fontSize: 9,
    position: "absolute",
    right: 0,
    top: "100%",
  },
});
