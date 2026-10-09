import {
  $color,
  $fontFamily,
  $fontSize,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

import { formatHour } from "#lib/utils/date-time-format.ts";

import {
  CALENDAR_HOURS,
  CALENDAR_MIN_HOUR_HEIGHT,
} from "./calendar-time-scale.ts";

interface CalendarContentProps {
  readonly children: ReactNode;
}

/** Hour rail and interval bodies sharing the timeline's column tracks. */
export function CalendarContent({ children }: CalendarContentProps) {
  return (
    <div
      {...stylex.props(
        styles.root,
        styles.rows(CALENDAR_HOURS * CALENDAR_MIN_HOUR_HEIGHT)
      )}
    >
      <div {...stylex.props(styles.hourRail)}>
        {Array.from({ length: CALENDAR_HOURS - 1 }, (_, index) => {
          const hour = index + 1;

          return (
            <div
              key={hour}
              {...stylex.props(
                styles.hourLabel,
                styles.hourPosition(`${(hour / CALENDAR_HOURS) * 100}%`)
              )}
            >
              {formatHour(hour)}
            </div>
          );
        })}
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
    scrollBehavior: "smooth",
    minHeight: 0,
    minWidth: 0,
    overflowX: "hidden",
    overflowY: "auto",
    overscrollBehaviorY: "none",
  },
  rows: (height: number) => ({
    gridTemplateRows: `minmax(${height}px, 1fr)`,
  }),
  hourRail: {
    position: "relative",
    borderRightColor: $color.border,
    borderRightStyle: "solid",
    borderRightWidth: 1,
    minWidth: 0,
  },
  hourLabel: {
    color: $color.mutedForeground,
    fontFamily: $fontFamily.monospace,
    fontSize: $fontSize.xs,
    position: "absolute",
    transform: "translateY(-50%)",
    right: $spacing[1.5],
  },
  hourPosition: (top: string) => ({ top }),
});
