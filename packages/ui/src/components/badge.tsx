import * as stylex from "@stylexjs/stylex";
import type { ComponentProps } from "react";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: 1,
    gap: $spacing[1],
    paddingBlock: $spacing[0.5],
    paddingInline: $spacing[2],
    alignItems: "center",
    display: "inline-flex",
    flexShrink: 0,
    fontSize: $fontSize.xs,
    fontWeight: $fontWeight.medium,
    justifyContent: "center",
    lineHeight: 1.25,
    whiteSpace: "nowrap",
  },
});

const variantStyles = stylex.create({
  primary: {
    borderColor: $color.primary,
    backgroundColor: $color.primary,
    color: $color.primaryForeground,
  },
  secondary: {
    borderColor: $color.border,
    backgroundColor: $color.secondary,
    color: $color.secondaryForeground,
  },
});

export interface BadgeProps
  extends BaseProps<ComponentProps<"span">>, StyleXProps {
  variant?: keyof typeof variantStyles;
}

export function Badge({ variant = "secondary", xstyle, ...props }: BadgeProps) {
  return (
    <span
      {...props}
      {...stylex.props(styles.root, variantStyles[variant], xstyle)}
    />
  );
}
