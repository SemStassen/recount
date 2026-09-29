import {
  colorVars,
  fontFamilyVars,
  fontSizeVars,
  fontWeightVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";

interface DayHeaderProps {
  day: DateTime.Zoned;
  isToday: boolean;
}

export function DayHeader({ day, isToday }: DayHeaderProps) {
  return (
    <div {...stylex.props(styles.root)}>
      <h2 {...stylex.props(styles.heading)}>
        <span {...stylex.props(isToday && styles.weekdayIsToday)}>
          {DateTime.format(day, { weekday: "short" })}
        </span>
        <span
          {...stylex.props(
            styles.dayNumber,
            isToday && styles.dayNumberIsToday
          )}
        >
          {DateTime.format(day, { day: "numeric" })}
        </span>
      </h2>
    </div>
  );
}

const styles = stylex.create({
  root: {
    alignItems: "center",
    backgroundColor: colorVars.background,
    display: "flex",
    justifyContent: "center",
    position: "sticky",
    zIndex: 4,
    borderBottomColor: colorVars.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    minHeight: 36,
    paddingLeft: "72px",
  },
  heading: {
    gap: spacingVars[1],
    alignItems: "center",
    color: colorVars.mutedForeground,
    display: "flex",
    fontFamily: fontFamilyVars.monospace,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    justifyContent: "center",
  },
  weekdayIsToday: {
    color: colorVars.foreground,
  },
  dayNumber: {
    borderRadius: "4px",
    paddingInline: spacingVars[0.5],
    alignItems: "center",
    display: "inline-flex",
    justifyContent: "center",
  },
  dayNumberIsToday: {
    backgroundColor: colorVars.primary,
    color: colorVars.primaryForeground,
  },
});
