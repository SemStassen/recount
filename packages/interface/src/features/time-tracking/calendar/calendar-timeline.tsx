import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

interface CalendarTimelineProps {
  readonly columns: string;
  readonly children: ReactNode;
}

/** All columns share one wall-clock scale and one scrolling timeline. */
export function CalendarTimeline({ columns, children }: CalendarTimelineProps) {
  return (
    <section {...stylex.props(styles.root, styles.columns(columns))}>
      {children}
    </section>
  );
}

const styles = stylex.create({
  root: {
    flex: 1,
    display: "grid",
    gridTemplateRows: "auto minmax(0, 1fr)",
    minHeight: 0,
    minWidth: 0,
  },
  columns: (columns: string) => ({ gridTemplateColumns: `72px ${columns}` }),
});
