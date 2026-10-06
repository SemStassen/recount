import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

import {
  CALENDAR_HOURS,
  CALENDAR_MIN_HOUR_HEIGHT,
} from "./calendar-time-scale.ts";

interface CalendarTimelineProps {
  readonly columns: string;
  readonly children: ReactNode;
}

/** All columns share one wall-clock scale and one scrolling timeline. */
export function CalendarTimeline({ columns, children }: CalendarTimelineProps) {
  return (
    <section {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.scrollArea)}>
        <div
          {...stylex.props(
            styles.grid,
            styles.columns(columns),
            styles.rows(CALENDAR_HOURS * CALENDAR_MIN_HOUR_HEIGHT)
          )}
        >
          {children}
        </div>
      </div>
    </section>
  );
}

const styles = stylex.create({
  root: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    minWidth: 0,
  },
  scrollArea: {
    flex: 1,
    scrollBehavior: "smooth",
    minHeight: 0,
    overflowX: "hidden",
    overflowY: "auto",
    overscrollBehaviorY: "none",
  },
  grid: {
    display: "grid",
    minHeight: "100%",
  },
  columns: (columns: string) => ({ gridTemplateColumns: `72px ${columns}` }),
  rows: (height: number) => ({
    gridTemplateRows: `auto minmax(${height}px, 1fr)`,
  }),
});
