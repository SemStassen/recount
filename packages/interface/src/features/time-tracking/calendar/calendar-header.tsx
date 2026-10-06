import { colorVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

import { CalendarColumnHeader } from "./calendar-column-header.tsx";

interface CalendarHeaderProps {
  readonly children: ReactNode;
}

/** One sticky header row sharing the timeline's column tracks. */
export function CalendarHeader({ children }: CalendarHeaderProps) {
  return (
    <div {...stylex.props(styles.root)}>
      <CalendarColumnHeader>
        <div {...stylex.props(styles.spacer)} />
      </CalendarColumnHeader>
      {children}
    </div>
  );
}

const styles = stylex.create({
  root: {
    gridColumn: "1 / -1",
    gridRow: 1,
    backgroundColor: colorVars.background,
    display: "grid",
    gridTemplateColumns: "subgrid",
    position: "sticky",
    zIndex: 4,
    minWidth: 0,
    top: 0,
  },
  spacer: {
    flex: 1,
    minHeight: 36,
  },
});
