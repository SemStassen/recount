import { Separator as SeparatorPrimitive } from "@base-ui/react/separator";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#/base-props.ts";

import { colorVars } from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    backgroundColor: colorVars.border,
    flexShrink: 0,
    height: {
      "[data-orientation=vertical]": "auto",
      default: 1,
    },
    width: {
      "[data-orientation=vertical]": 1,
      default: "100%",
    },
  },
});

export function Separator(props: BaseProps<SeparatorPrimitive.Props>) {
  return <SeparatorPrimitive {...props} {...stylex.props(styles.root)} />;
}
