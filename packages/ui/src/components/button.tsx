import { Button as ButtonPrimitive } from "@base-ui/react/button";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import { motionStyles } from "../styles.stylex.ts";
import {
  $boxShadow,
  $color,
  $controlHeight,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  base: {
    borderColor: "transparent",
    borderRadius: $radius.md,
    borderStyle: "solid",
    borderWidth: 1,
    textDecoration: "none",
    alignItems: "center",
    backgroundClip: "padding-box",
    cursor: {
      default: "pointer",
      ":disabled": "not-allowed",
    },
    display: "inline-flex",
    flexShrink: 0,
    fontFamily: "inherit",
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
    justifyContent: "center",
    lineHeight: 1,
    opacity: {
      ":disabled": 0.5,
    },
    outlineColor: {
      default: "transparent",
      ":focus-visible": $color.ring,
    },
    outlineOffset: 2,
    outlineStyle: "solid",
    outlineWidth: {
      default: 0,
      ":focus-visible": 2,
    },
    position: "relative",
    transitionDuration: "120ms",
    transitionProperty: "background-color, border-color, color, box-shadow",
    userSelect: "none",
    whiteSpace: "nowrap",
  },
});

const variantStyles = stylex.create({
  primary: {
    backgroundColor: {
      default: $color.primary,
      ":hover": $color.primaryHover,
    },
    color: $color.primaryForeground,
  },
  secondary: {
    borderColor: $color.border,
    backgroundColor: {
      default: $color.secondary,
      ":hover": $color.secondaryHover,
    },
    boxShadow: $boxShadow.xs,
    color: $color.secondaryForeground,
  },
  ghost: {
    backgroundColor: {
      default: "transparent",
      ":hover": $color.muted,
    },
    color: {
      default: $color.mutedForeground,
      ":hover": $color.foreground,
    },
  },
  destructive: {
    backgroundColor: {
      default: $color.destructive,
      ":hover": $color.destructiveHover,
    },
    color: $color.destructiveForeground,
  },
  outline: {
    borderColor: $color.borderStrong,
    backgroundColor: {
      default: "transparent",
      ":hover": $color.secondary,
    },
    color: $color.foreground,
  },
});

const sizeStyles = stylex.create({
  "icon-sm": {
    paddingInline: $spacing[0.5],
    height: $controlHeight.sm,
    minWidth: $controlHeight.sm,
  },
  md: {
    gap: $spacing[1.5],
    paddingInline: $spacing[2.5],
    height: $controlHeight.md,
  },
  xl: {
    paddingInline: $spacing[4],
    height: $controlHeight.xl,
  },
  sm: {
    gap: $spacing[1],
    paddingInline: $spacing[2],
    fontSize: $fontSize.xs,
    height: $controlHeight.sm,
  },
});

interface ButtonProps extends BaseProps<ButtonPrimitive.Props>, StyleXProps {
  variant?: keyof typeof variantStyles;
  size?: keyof typeof sizeStyles;
}

export function Button({
  variant = "primary",
  size = "md",
  xstyle,
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      {...props}
      {...stylex.props(
        styles.base,
        variantStyles[variant],
        sizeStyles[size],
        motionStyles.reducedMotion,
        xstyle
      )}
    />
  );
}

export { Button as ButtonPrimitive } from "@base-ui/react/button";
