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
  outline: {
    borderColor: $color.border,
    borderRadius: $radius.sm,
    borderStyle: "solid",
    borderWidth: 1,
    paddingInline: $spacing[1],
    height: 20,
    minWidth: 20,
  },
  ghost: {
    borderWidth: 0,
    paddingInline: 0,
  },
  group: {
    gap: $spacing[1],
    alignItems: "center",
    display: "inline-flex",
  },
});

export interface KbdProps
  extends BaseProps<ComponentProps<"kbd">>, StyleXProps {
  readonly variant: "outline" | "ghost";
}

export function Kbd({ variant, xstyle, ...props }: KbdProps) {
  return (
    <kbd {...props} {...stylex.props(styles.kbd, styles[variant], xstyle)} />
  );
}

export interface KbdGroupProps
  extends BaseProps<ComponentProps<"span">>, StyleXProps {}

export function KbdGroup({ xstyle, ...props }: KbdGroupProps) {
  return <span {...props} {...stylex.props(styles.group, xstyle)} />;
}
