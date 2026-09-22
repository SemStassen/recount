import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#/base-props.ts";

import { motionStyles } from "../styles.stylex.ts";
import { colorVars } from "../tokens.stylex.ts";

const spin = stylex.keyframes({
  to: { transform: "rotate(360deg)" },
});

const styles = stylex.create({
  root: {
    borderColor: colorVars.borderStrong,
    borderRadius: "50%",
    borderStyle: "solid",
    borderWidth: 1.5,
    animationDuration: "700ms",
    animationIterationCount: "infinite",
    animationName: spin,
    animationTimingFunction: "linear",
    display: "inline-block",
    flexShrink: 0,
    borderRightColor: colorVars.foreground,
  },
});

const sizeStyles = stylex.create({
  sm: { height: 14, width: 14 },
  md: { height: 18, width: 18 },
});

export interface SpinnerProps extends BaseProps<React.ComponentProps<"span">> {
  size?: keyof typeof sizeStyles;
}

export function Spinner({ size = "md", ...props }: SpinnerProps) {
  return (
    <span
      {...props}
      aria-hidden="true"
      {...stylex.props(
        styles.root,
        sizeStyles[size],
        motionStyles.reducedMotion
      )}
    />
  );
}
