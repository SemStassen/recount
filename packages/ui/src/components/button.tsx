import { Button as ButtonPrimitive } from "@base-ui/react/button";
import * as stylex from "@stylexjs/stylex";

import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  sizeVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  base: {
    position: "relative",
    display: "inline-flex",
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radiusVars.lg,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "transparent",
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    backgroundClip: "padding-box",
    whiteSpace: "nowrap",
    userSelect: "none",
    outline: {
      ":focus-visible": colorVars.ring,
    },
    opacity: {
      ":disabled": 0.6,
    },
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
    backgroundColor: {
      default: colorVars.secondary,
      ":hover": colorVars.secondaryHover,
    },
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
});

const sizeStyles = stylex.create({
  "icon-sm": {
    height: sizeVars.controlSm,
    minWidth: sizeVars.controlSm,
    paddingInline: spacingVars[0.5],
  },
  md: {
    height: sizeVars.controlMd,
    gap: spacingVars[1.5],
    paddingInline: spacingVars[2.5],
  },
  xl: {
    height: sizeVars.controlXl,
    paddingInline: spacingVars[4],
  },
});

type ButtonProps = ButtonPrimitive.Props & {
  variant?: keyof typeof variantStyles;
  size?: keyof typeof sizeStyles;
};

export function Button({
  variant = "primary",
  size = "md",
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      {...props}
      {...stylex.props(styles.base, variantStyles[variant], sizeStyles[size])}
    />
  );
}

export { Button as ButtonPrimitive } from "@base-ui/react/button";
