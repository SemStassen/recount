import { Input as InputPrimitive } from "@base-ui/react/input";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#/base-props.ts";

import { motionStyles } from "../styles.stylex.ts";
import {
  colorVars,
  controlHeightVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "../tokens.stylex.ts";

export const inputStyles = stylex.create({
  base: {
    borderColor: {
      default: colorVars.input,
      ":hover": colorVars.borderStrong,
    },
    borderRadius: radiusVars.md,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: colorVars.background,
    color: colorVars.foreground,
    fontFamily: "inherit",
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.regular,
    transitionDuration: "120ms",
    transitionProperty: "border-color, box-shadow",
    width: "100%",
  },
  content: {
    opacity: {
      ":disabled": 0.6,
    },
    "::placeholder": {
      color: colorVars.mutedForeground,
    },
  },
  focusRing: {
    outlineColor: {
      default: "transparent",
      ":focus-visible": colorVars.ring,
    },
    outlineOffset: -1,
    outlineStyle: "solid",
    outlineWidth: 2,
  },
});

export const inputSizeStyles = stylex.create({
  md: {
    gap: spacingVars[1.5],
    paddingInline: spacingVars[2],
    height: controlHeightVars.md,
  },
  xl: {
    padding: spacingVars[3],
    height: controlHeightVars.xl,
  },
});

export interface InputProps
  extends
    BaseProps<Omit<InputPrimitive.Props, "children" | "size">>,
    StyleXProps {
  size?: keyof typeof inputSizeStyles;
}

export function Input({ size = "md", xstyle, ...props }: InputProps) {
  return (
    <InputPrimitive
      {...props}
      {...stylex.props(
        inputStyles.base,
        inputStyles.content,
        inputStyles.focusRing,
        inputSizeStyles[size],
        motionStyles.reducedMotion,
        xstyle
      )}
    />
  );
}

export { Input as InputPrimitive } from "@base-ui/react/input";
