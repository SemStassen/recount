import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#/base-props.ts";

import { colorVars, radiusVars } from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    borderRadius: radiusVars.full,
    display: "inline-block",
    flexShrink: 0,
    height: 7,
    width: 7,
  },
});

const stateStyles = stylex.create({
  neutral: { backgroundColor: colorVars.mutedForeground },
  success: { backgroundColor: colorVars.success },
  warning: { backgroundColor: colorVars.warning },
  destructive: { backgroundColor: colorVars.destructive },
});

export interface StatusDotProps extends BaseProps<
  React.ComponentProps<"span">
> {
  state?: keyof typeof stateStyles;
}

export function StatusDot({ state = "neutral", ...props }: StatusDotProps) {
  return (
    <span
      aria-hidden={props["aria-label"] === undefined}
      {...props}
      {...stylex.props(styles.root, stateStyles[state])}
    />
  );
}
