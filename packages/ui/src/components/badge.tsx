import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#/base-props.ts";

import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  base: {
    borderRadius: radiusVars.full,
    gap: spacingVars[1],
    paddingInline: spacingVars[2],
    alignItems: "center",
    display: "inline-flex",
    fontSize: fontSizeVars.xs,
    fontWeight: fontWeightVars.medium,
    lineHeight: 1,
    whiteSpace: "nowrap",
    minHeight: 22,
  },
});

const variantStyles = stylex.create({
  neutral: {
    backgroundColor: colorVars.secondary,
    color: colorVars.secondaryForeground,
  },
  primary: {
    backgroundColor: colorVars.primary,
    color: colorVars.primaryForeground,
  },
  success: {
    backgroundColor: "color-mix(in srgb, currentColor 10%, transparent)",
    color: colorVars.success,
  },
  warning: {
    backgroundColor: "color-mix(in srgb, currentColor 10%, transparent)",
    color: colorVars.warning,
  },
  destructive: {
    backgroundColor: "color-mix(in srgb, currentColor 10%, transparent)",
    color: colorVars.destructive,
  },
});

export interface BadgeProps extends BaseProps<React.ComponentProps<"span">> {
  children?: React.ReactNode;
  variant?: keyof typeof variantStyles;
}

export function Badge({ variant = "neutral", ...props }: BadgeProps) {
  return (
    <span {...props} {...stylex.props(styles.base, variantStyles[variant])} />
  );
}
