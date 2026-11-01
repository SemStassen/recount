import { useAtomValue } from "@effect/atom-react";
import { $color, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

import { formatUtcOffset } from "#lib/utils/date-time-format.ts";

import { CalendarNowIndicator } from "./calendar-now-indicator.tsx";
import { calendarSelectionAtom, calendarScaleAtom } from "./calendar-state.ts";
import { calendarScrollProps } from "./interaction/calendar-dom.ts";
import { calendarMinHourHeight } from "./layout/calendar-time-scale.ts";

/** Formats a 24-hour clock hour without needing a date or time zone. */
function formatHour(hour: number) {
  return `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;
}

interface CalendarTimeGridProps {
  readonly children: ReactNode;
}

/** Time axis and lanes sharing the timeline's column tracks. */
export function CalendarTimeGrid({ children }: CalendarTimeGridProps) {
  const { focusedDay: day } = useAtomValue(calendarSelectionAtom);
  const scale = useAtomValue(calendarScaleAtom(day));

  return (
    <div
      {...calendarScrollProps}
      {...stylex.props(
        styles.root,
        styles.rows((scale.totalScaleMinutes / 60) * calendarMinHourHeight)
      )}
    >
      <div {...stylex.props(styles.timeAxis)}>
        <CalendarNowIndicator day={day} placement="time-axis" />
        {scale.ticks.map((tick) => (
          <div
            key={tick.minute}
            {...stylex.props(
              styles.hourLabel,
              styles.hourPosition(tick.topPercent)
            )}
          >
            {tick.clockMinute === 0
              ? formatHour(tick.hour)
              : `${tick.hour}:${String(tick.clockMinute).padStart(2, "0")}`}
            {tick.offset != null && (
              <span {...stylex.props(styles.offset)}>
                {formatUtcOffset(tick.offset)}
              </span>
            )}
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}

const styles = stylex.create({
  root: {
    gridColumn: "1 / -1",
    gridRow: 2,
    display: "grid",
    gridTemplateColumns: "subgrid",
    scrollBehavior: "auto",
    minHeight: 0,
    minWidth: 0,
    overflowX: "hidden",
    overflowY: "auto",
    overscrollBehaviorY: "none",
  },
  rows: (heightPixels: number) => ({
    gridTemplateRows: `minmax(${heightPixels}px, 1fr)`,
  }),
  timeAxis: {
    position: "relative",
    borderRightColor: $color.border,
    borderRightStyle: "solid",
    borderRightWidth: 1,
    minWidth: 0,
  },
  hourLabel: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontVariantNumeric: "tabular-nums",
    position: "absolute",
    transform: "translateY(-50%)",
    right: $spacing[1.5],
  },
  hourPosition: (topPercent: number) => ({ top: `${topPercent}%` }),
  offset: {
    display: "block",
    fontSize: 9,
  },
});
