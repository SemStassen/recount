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
import { calendarDayCountAtom } from "#atoms/device-settings.ts";
import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { useTimeFormat } from "#hooks/use-time-format.ts";
import { isSameDayInZone } from "#lib/date-time.ts";

import { calendarSelectionAtom, calendarScaleAtom } from "../calendar-state.ts";
import { $calendarLayer, $calendarLayout } from "./calendar-layout.stylex.ts";
import { getCalendarDays } from "./layout/calendar-time-scale.ts";

interface CalendarNowIndicatorProps {
  readonly day: DateTime.Zoned;
  readonly placement?: "time-axis" | "lane";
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
    height: $spacing[0.5],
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
    height: $spacing[2],
    left: -4,
    top: "50%",
    width: $spacing[2],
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
    fontSize: $calendarLayout.offsetFontSize,
    position: "absolute",
    right: 0,
    top: "100%",
  },
});

export function CalendarNowIndicator({
  day,
  placement = "lane",
}: CalendarNowIndicatorProps) {
  const { focusedDay } = useAtomValue(calendarSelectionAtom);
  const dayCount = useAtomValue(calendarDayCountAtom);
  const scale = useAtomValue(calendarScaleAtom(day));
  const nowUtc = useAtomValue(nowUtcMinuteAtom);

  const { weekStartsOn } = useQuerySuspense(getUserPreferencesQuery);
  const timeFormat = useTimeFormat();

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
    const { clock, offset } = timeFormat.timeParts(
      DateTime.setZone(nowUtc, day.zone)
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
