import { $color } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

interface CalendarColumnBodyProps {
  readonly children: ReactNode;
}

export function CalendarColumnBody({ children }: CalendarColumnBodyProps) {
  return <div {...stylex.props(styles.root)}>{children}</div>;
}

const styles = stylex.create({
  root: {
    backgroundImage: `linear-gradient(to bottom, ${$color.background} 0px 1px, transparent 1px calc(100% - 1px), ${$color.background} calc(100% - 1px)), repeating-linear-gradient(to bottom, ${$color.border} 0px 1px, transparent 1px 4.166666667%)`,
    display: "flex",
    isolation: "isolate",
    position: "relative",
    borderRightColor: $color.border,
    borderRightStyle: "solid",
    borderRightWidth: {
      default: 1,
      ":last-child": 0,
    },
    minWidth: 0,
  },
});
