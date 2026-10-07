import { $color } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

interface CalendarColumnHeaderProps {
  readonly children: ReactNode;
}

export function CalendarColumnHeader({ children }: CalendarColumnHeaderProps) {
  return <div {...stylex.props(styles.root)}>{children}</div>;
}

const styles = stylex.create({
  root: {
    alignItems: "center",
    backgroundColor: $color.background,
    display: "flex",
    flexWrap: "wrap",
    borderBottomColor: $color.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    borderRightColor: $color.border,
    borderRightStyle: "solid",
    borderRightWidth: {
      default: 1,
      ":last-child": 0,
    },
    minWidth: 0,
  },
});
