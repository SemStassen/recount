import { Input as InputPrimitive } from "@base-ui/react/input";
import * as stylex from "@stylexjs/stylex";

import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  sizeVars,
  spacingVars,
} from "../tokens.stylex.ts";

export const inputStyles = stylex.create({
  base: {
    backgroundColor: "transparent",
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    color: colorVars.foreground,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    width: "100%",
  },
  content: {
    "::placeholder": {
      color: colorVars.mutedForeground,
    },
    opacity: {
      ":disabled": 0.6,
    },
  },
  focusRing: {
    outlineColor: {
      default: "transparent",
      ":focus-visible": colorVars.ring,
    },
    outlineStyle: "solid",
    outlineWidth: {
      default: 0,
      ":focus-visible": 1,
    },
  },
});

export const inputSizeStyles = stylex.create({
  md: {
    height: sizeVars.controlMd,
    gap: spacingVars[1.5],
    paddingInline: spacingVars[2],
  },
  xl: {
    height: sizeVars.controlXl,
    padding: spacingVars[3],
  },
});

export type InputProps = Omit<InputPrimitive.Props, "size"> & {
  size?: keyof typeof inputSizeStyles;
  xstyle?: stylex.StyleXStyles;
};

export function Input({ size = "md", xstyle, ...props }: InputProps) {
  return (
    <InputPrimitive
      {...props}
      {...stylex.props(
        inputStyles.base,
        inputStyles.content,
        inputStyles.focusRing,
        inputSizeStyles[size],
        xstyle
      )}
    />
  );
}

export { Input as InputPrimitive } from "@base-ui/react/input";
