import {
  colorVars,
  fontFamilyVars,
  spacingVars,
  fontSizeVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

interface HourRailProps {
  hours: Array<number>;
}

export function HourRail({ hours }: HourRailProps) {
  return (
    <div {...stylex.props(styles.root)}>
      {hours.map((hour) => {
        if (hour === 0) {
          return null;
        }

        return (
          <div
            key={hour}
            {...stylex.props(
              styles.label,
              styles.position(`${(hour / 24) * 100}%`)
            )}
          >
            {hour}:00
          </div>
        );
      })}
    </div>
  );
}

const styles = stylex.create({
  root: {
    position: "sticky",
    borderRightColor: colorVars.border,
    borderRightStyle: "solid",
    borderRightWidth: 1,
  },
  label: {
    color: colorVars.mutedForeground,
    fontFamily: fontFamilyVars.monospace,
    fontSize: fontSizeVars.xs,
    position: "absolute",
    transform: "translateY(-50%)",
    right: spacingVars[2],
  },
  position: (top: string) => ({ top }),
});
