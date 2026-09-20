import { Menubar as MenubarPrimitive } from "@base-ui/react/menubar";
import * as stylex from "@stylexjs/stylex";

import type { BasePropsWithChildren } from "#/base-props.ts";

import { colorVars, radiusVars, spacingVars } from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    padding: spacingVars[0.5],
    borderColor: colorVars.border,
    borderRadius: radiusVars.md,
    borderStyle: "solid",
    borderWidth: 1,
    gap: spacingVars[0.5],
    alignItems: "center",
    backgroundColor: colorVars.background,
    display: "flex",
  },
});

export function Menubar(props: BasePropsWithChildren<MenubarPrimitive.Props>) {
  return <MenubarPrimitive {...props} {...stylex.props(styles.root)} />;
}
