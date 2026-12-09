import { useAtomValue } from "@effect/atom-react";
import { $color, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

import { useTimeFormat } from "#hooks/use-time-format.ts";
import { formatUtcOffset } from "#lib/date-time-format.ts";

import { calendarSelectionAtom, calendarScaleAtom } from "../calendar-state.ts";
import { $calendarLayout } from "./calendar-layout.stylex.ts";
import { CalendarNowIndicator } from "./calendar-now-indicator.tsx";
import { calendarScrollProps } from "./interaction/calendar-dom.ts";
import { calendarMinHourHeight } from "./layout/calendar-time-scale.ts";

interface CalendarTimeGridProps {
  readonly children: ReactNode;
}

const styles = stylex.create({
  root: {
    gridRow: 2,
    display: "grid",
    gridColumnEnd: -1,
    gridColumnStart: 1,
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
    fontSize: $calendarLayout.offsetFontSize,
  },
});

export function CalendarTimeGrid({ children }: CalendarTimeGridProps) {
  const { focusedDay: day } = useAtomValue(calendarSelectionAtom);
  const scale = useAtomValue(calendarScaleAtom(day));
  const timeFormat = useTimeFormat();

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
            {timeFormat.wallClock(tick.hour, tick.clockMinute)}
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
