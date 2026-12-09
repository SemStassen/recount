import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#base-props.ts";

import { $spacing } from "../tokens.stylex.ts";

const spin = stylex.keyframes({
  to: { transform: "rotate(360deg)" },
});

const styles = stylex.create({
  root: {
    borderColor: "color-mix(in oklch, currentColor 25%, transparent)",
    borderRadius: "50%",
    borderStyle: "solid",
    borderWidth: 1.5,
    animationDuration: "700ms",
    animationIterationCount: "infinite",
    animationName: spin,
    animationTimingFunction: "linear",
    display: "inline-block",
    flexShrink: 0,
    borderRightColor: "currentColor",
  },
});

const sizeStyles = stylex.create({
  sm: { height: $spacing[3.5], width: $spacing[3.5] },
  md: { height: $spacing[4.5], width: $spacing[4.5] },
});

export interface SpinnerProps extends BaseProps<React.ComponentProps<"span">> {
  size?: keyof typeof sizeStyles;
}

export function Spinner({ size = "md", ...props }: SpinnerProps) {
  return (
    <span
      {...props}
      aria-hidden="true"
      {...stylex.props(styles.root, sizeStyles[size])}
    />
  );
}
