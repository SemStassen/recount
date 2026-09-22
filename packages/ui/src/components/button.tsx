import { Button as ButtonPrimitive } from "@base-ui/react/button";
import * as stylex from "@stylexjs/stylex";

import type { StyleXProps } from "#/base-props.ts";

import { motionStyles } from "../styles.stylex.ts";
import {
  boxShadowVars,
  colorVars,
  controlHeightVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  base: {
    borderColor: "transparent",
    borderRadius: radiusVars.md,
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
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    justifyContent: "center",
    lineHeight: 1,
    opacity: {
      ":disabled": 0.5,
    },
    outlineColor: {
      default: "transparent",
      ":focus-visible": colorVars.ring,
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
      default: colorVars.primary,
      ":hover": colorVars.primaryHover,
    },
    color: colorVars.primaryForeground,
  },
  secondary: {
    borderColor: colorVars.border,
    backgroundColor: {
      default: colorVars.secondary,
      ":hover": colorVars.secondaryHover,
    },
    boxShadow: boxShadowVars.xs,
    color: colorVars.secondaryForeground,
  },
  ghost: {
    backgroundColor: {
      default: "transparent",
      ":hover": colorVars.muted,
    },
    color: {
      default: colorVars.mutedForeground,
      ":hover": colorVars.foreground,
    },
  },
  destructive: {
    backgroundColor: {
      default: colorVars.destructive,
      ":hover": colorVars.destructiveHover,
    },
    color: colorVars.destructiveForeground,
  },
  outline: {
    borderColor: colorVars.borderStrong,
    backgroundColor: {
      default: "transparent",
      ":hover": colorVars.secondary,
    },
    color: colorVars.foreground,
  },
});

const sizeStyles = stylex.create({
  "icon-sm": {
    paddingInline: spacingVars[0.5],
    height: controlHeightVars.sm,
    minWidth: controlHeightVars.sm,
  },
  md: {
    gap: spacingVars[1.5],
    paddingInline: spacingVars[2.5],
    height: controlHeightVars.md,
  },
  xl: {
    paddingInline: spacingVars[4],
    height: controlHeightVars.xl,
  },
  sm: {
    gap: spacingVars[1],
    paddingInline: spacingVars[2],
    fontSize: fontSizeVars.xs,
    height: controlHeightVars.sm,
  },
});

interface ButtonProps extends StyleXProps<ButtonPrimitive.Props> {
  children?: React.ReactNode;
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
