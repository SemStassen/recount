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

const styles = stylex.create({
  base: {
    backgroundColor: "transparent",
    "::placeholder": {
      color: colorVars.mutedForeground,
    },
    color: colorVars.foreground,
    borderRadius: radiusVars.lg,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colorVars.border,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    outline: {
      default: "red",
      ":focus-visible": `1px ${colorVars.ring} solid `,
    },
    opacity: {
      ":disabled": 0.6,
    },
    width: "100%",
  },
});

const sizeStyles = stylex.create({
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
  size?: keyof typeof sizeStyles;
};

export function Input({ size = "md", ...props }: InputProps) {
  return (
    <InputPrimitive
      {...props}
      {...stylex.props(styles.base, sizeStyles[size])}
    />
  );
}

export { Input as InputPrimitive } from "@base-ui/react/input";
