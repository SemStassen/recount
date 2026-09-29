import {
  colorVars,
  fontFamilyVars,
  fontSizeVars,
  radiusVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { DateTime } from "effect";

import { formatTime } from "#lib/utils/date-time-format.ts";

interface NowLineProps {
  time: DateTime.Zoned;
  top: string;
}

export function NowLine({ time, top }: NowLineProps) {
  return (
    <div {...stylex.props(styles.root)} style={{ top }}>
      <span {...stylex.props(styles.dot)} />
      <span {...stylex.props(styles.label)}>{formatTime(time)}</span>
    </div>
  );
}

const styles = stylex.create({
  root: {
    insetInline: 0,
    backgroundColor: colorVars.primary,
    pointerEvents: "none",
    position: "absolute",
    zIndex: 3,
    height: 2,
  },
  dot: {
    borderRadius: radiusVars.full,
    backgroundColor: colorVars.primary,
    position: "absolute",
    transform: "translateY(-50%)",
    height: 8,
    left: -4,
    top: "50%",
    width: 8,
  },
  label: {
    borderRadius: radiusVars.sm,
    paddingBlock: spacingVars[0.5],
    paddingInline: spacingVars[1],
    backgroundColor: colorVars.primary,
    color: colorVars.primaryForeground,
    fontFamily: fontFamilyVars.monospace,
    fontSize: fontSizeVars.xs,
    position: "absolute",
    transform: "translateY(-50%)",
    left: spacingVars[2],
    top: "50%",
  },
});
