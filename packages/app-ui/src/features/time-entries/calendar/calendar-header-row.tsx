import { $color } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

import { CalendarHeaderCell } from "./calendar-header-cell.tsx";

interface CalendarHeaderRowProps {
  readonly children: ReactNode;
}

const styles = stylex.create({
  root: {
    gridRow: 1,
    backgroundColor: $color.background,
    display: "grid",
    gridColumnEnd: -1,
    gridColumnStart: 1,
    gridTemplateColumns: "subgrid",
    minWidth: 0,
  },
});

export function CalendarHeaderRow({ children }: CalendarHeaderRowProps) {
  return (
    <div {...stylex.props(styles.root)}>
      <CalendarHeaderCell />
      {children}
    </div>
  );
}
