import { $color } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

import { CalendarHeaderCell } from "./calendar-header-cell.tsx";

interface CalendarHeaderRowProps {
  readonly children: ReactNode;
}

/** One non-scrolling header row sharing the timeline's column tracks. */
export function CalendarHeaderRow({ children }: CalendarHeaderRowProps) {
  return (
    <div {...stylex.props(styles.root)}>
      <CalendarHeaderCell />
      {children}
    </div>
  );
}

const styles = stylex.create({
  root: {
    gridColumn: "1 / -1",
    gridRow: 1,
    backgroundColor: $color.background,
    display: "grid",
    gridTemplateColumns: "subgrid",
    minWidth: 0,
  },
});
