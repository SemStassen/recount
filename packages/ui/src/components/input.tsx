import { Input as InputPrimitive } from "@base-ui/react/input";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import { focusStyles, motionStyles } from "../mixins.stylex.ts";
import {
  $color,
  $controlHeight,
  $duration,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "../tokens.stylex.ts";

export const inputStyles = stylex.create({
  base: {
    borderRadius: $radius.md,
    borderStyle: "solid",
    borderWidth: 1,
    fontFamily: "inherit",
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.regular,
    transitionDuration: $duration.fast,
    transitionProperty: "border-color, box-shadow",
    width: "100%",
  },
  content: {
    opacity: {
      ":disabled": 0.6,
    },
    "::placeholder": {
      color: $color.mutedForeground,
    },
  },
});

export const inputVariantStyles = stylex.create({
  default: {
    borderColor: {
      default: $color.input,
      ":hover": $color.borderStrong,
    },
    backgroundColor: $color.background,
    color: $color.foreground,
  },
  ghost: {
    borderColor: {
      default: "transparent",
      ":focus-visible": "transparent",
      ":hover": "transparent",
    },
    backgroundColor: {
      default: "transparent",
      ":hover": $color.muted,
    },
    boxShadow: "none",
    color: $color.foreground,
    outlineStyle: "none",
  },
});

export const inputSizeStyles = stylex.create({
  md: {
    gap: $spacing[1.5],
    paddingInline: $spacing[2],
    height: $controlHeight.md,
  },
  xl: {
    padding: $spacing[3],
    fontSize: $fontSize.xl,
    height: $controlHeight.xl,
  },
});

export interface InputProps
  extends
    BaseProps<Omit<InputPrimitive.Props, "children" | "size">>,
    StyleXProps {
  size?: keyof typeof inputSizeStyles;
  variant?: keyof typeof inputVariantStyles;
}

export function Input({
  size = "md",
  variant = "default",
  xstyle,
  ...props
}: InputProps) {
  return (
    <InputPrimitive
      {...props}
      {...stylex.props(
        inputStyles.base,
        inputStyles.content,
        inputVariantStyles[variant],
        inputSizeStyles[size],
        variant !== "ghost" && focusStyles.insetRing,
        motionStyles.reducedMotion,
        xstyle
      )}
    />
  );
}

export { Input as InputPrimitive } from "@base-ui/react/input";
