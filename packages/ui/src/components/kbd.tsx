import * as stylex from "@stylexjs/stylex";
import type { ComponentProps } from "react";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import {
  $color,
  $fontFamily,
  $fontSize,
  $radius,
  $spacing,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  kbd: {
    alignItems: "center",
    color: $color.mutedForeground,
    display: "inline-flex",
    fontFamily: $fontFamily.monospace,
    fontSize: $fontSize.xs,
    justifyContent: "center",
  },
  group: {
    gap: $spacing[1],
    alignItems: "center",
    display: "inline-flex",
  },
});

const variantStyles = stylex.create({
  outline: {
    borderColor: $color.border,
    borderRadius: $radius.sm,
    borderStyle: "solid",
    borderWidth: 1,
    paddingInline: $spacing[1],
    height: $spacing[5],
    minWidth: $spacing[5],
  },
  ghost: {
    borderWidth: 0,
    paddingInline: 0,
  },
});

export interface KbdProps
  extends BaseProps<ComponentProps<"kbd">>, StyleXProps {
  readonly variant: keyof typeof variantStyles;
}

export function Kbd({ variant, xstyle, ...props }: KbdProps) {
  return (
    <kbd
      {...props}
      {...stylex.props(styles.kbd, variantStyles[variant], xstyle)}
    />
  );
}

export interface KbdGroupProps
  extends BaseProps<ComponentProps<"span">>, StyleXProps {}

export function KbdGroup({ xstyle, ...props }: KbdGroupProps) {
  return <span {...props} {...stylex.props(styles.group, xstyle)} />;
}
