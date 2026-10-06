import {
  colorVars,
  fontFamilyVars,
  fontSizeVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

import { formatHour } from "#lib/utils/date-time-format.ts";

import { CALENDAR_HOURS } from "./calendar-time-scale.ts";

interface CalendarContentProps {
  readonly children: ReactNode;
}

/** Hour rail and interval bodies sharing the timeline's column tracks. */
export function CalendarContent({ children }: CalendarContentProps) {
  return (
    <div {...stylex.props(styles.root)}>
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
    minWidth: 0,
  },
  hourRail: {
    position: "relative",
    borderRightColor: colorVars.border,
    borderRightStyle: "solid",
    borderRightWidth: 1,
    minWidth: 0,
  },
  hourLabel: {
    color: colorVars.mutedForeground,
    fontFamily: fontFamilyVars.monospace,
    fontSize: fontSizeVars.xs,
    position: "absolute",
    transform: "translateY(-50%)",
    right: spacingVars[1.5],
  },
  hourPosition: (top: string) => ({ top }),
});
