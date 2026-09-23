import { Separator as SeparatorPrimitive } from "@base-ui/react/separator";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#/base-props.ts";

import { colorVars } from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    backgroundColor: colorVars.border,
    flexShrink: 0,
  },
});

const orientationStyles = stylex.create({
  horizontal: {
    height: 1,
    width: "100%",
  },
  vertical: {
    height: "100%",
    width: 1,
  },
});

export interface SeparatorProps
  extends BaseProps<SeparatorPrimitive.Props>, StyleXProps {}

export function Separator({
  orientation = "horizontal",
  xstyle,
  ...props
}: SeparatorProps) {
  return (
    <SeparatorPrimitive
      {...props}
      orientation={orientation}
      {...stylex.props(styles.root, orientationStyles[orientation], xstyle)}
    />
  );
}
