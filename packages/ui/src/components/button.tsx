import { Button as ButtonPrimitive } from "@base-ui/react/button";
import * as stylex from "@stylexjs/stylex";

import { colorVars, radiusVars } from "../tokens.stylex";

const styles = stylex.create({
  base: {
    position: "relative",
    display: "inline-flex",
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radiusVars.lg,
  },
});

const variantVariants = stylex.create({
  primary: {
    backgroundColor: {
      default: colorVars.primary,
      ":hover": `${colorVars.primary}/80`,
    },
    color: colorVars.primaryForeground,
  },
});

const sizeVariants = stylex.create({
  md: {
    height: 32,
    gap: 6,
    paddingInline: 10,
  },
});

type ButtonProps = ButtonPrimitive.Props & {
  variant?: keyof typeof variantVariants;
  size?: keyof typeof sizeVariants;
};

export function Button({
  variant = "primary",
  size = "md",
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      {...props}
      {...stylex.props(
        styles.base,
        variantVariants[variant],
        sizeVariants[size]
      )}
    />
  );
}
