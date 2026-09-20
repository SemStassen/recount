import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import {
  colorVars,
  controlHeightVars,
  fontSizeVars,
  radiusVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    gap: spacingVars[1],
    alignItems: "center",
    display: "flex",
  },
  group: {
    gap: spacingVars[0.5],
    alignItems: "center",
    display: "flex",
  },
  button: {
    borderRadius: radiusVars.md,
    borderWidth: 0,
    paddingInline: spacingVars[2],
    alignItems: "center",
    backgroundColor: {
      "[data-pressed]": colorVars.accent,
      default: "transparent",
      ":hover": colorVars.muted,
    },
    color: colorVars.foreground,
    display: "inline-flex",
    fontSize: fontSizeVars.sm,
    justifyContent: "center",
    height: controlHeightVars.sm,
    minWidth: controlHeightVars.sm,
  },
  separator: {
    marginInline: spacingVars[1],
    backgroundColor: colorVars.border,
    height: 20,
    width: 1,
  },
});

export function Toolbar(
  props: BasePropsWithChildren<ToolbarPrimitive.Root.Props>
) {
  return <ToolbarPrimitive.Root {...props} {...stylex.props(styles.root)} />;
}

export function ToolbarGroup(
  props: BasePropsWithChildren<ToolbarPrimitive.Group.Props>
) {
  return <ToolbarPrimitive.Group {...props} {...stylex.props(styles.group)} />;
}

export function ToolbarButton(
  props: BasePropsWithChildren<ToolbarPrimitive.Button.Props>
) {
  return (
    <ToolbarPrimitive.Button {...props} {...stylex.props(styles.button)} />
  );
}

export function ToolbarLink(
  props: BasePropsWithChildren<ToolbarPrimitive.Link.Props>
) {
  return <ToolbarPrimitive.Link {...props} {...stylex.props(styles.button)} />;
}

export function ToolbarInput(props: BaseProps<ToolbarPrimitive.Input.Props>) {
  return <ToolbarPrimitive.Input {...props} />;
}

export function ToolbarSeparator(
  props: BaseProps<ToolbarPrimitive.Separator.Props>
) {
  return (
    <ToolbarPrimitive.Separator
      {...props}
      {...stylex.props(styles.separator)}
    />
  );
}

export { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar";
