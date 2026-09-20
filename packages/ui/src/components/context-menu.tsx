import { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu";
import * as stylex from "@stylexjs/stylex";

import type { BasePropsWithChildren } from "#/base-props.ts";

import {
  boxShadowVars,
  colorVars,
  controlHeightVars,
  fontSizeVars,
  radiusVars,
  spacingVars,
  zIndexVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  positioner: {
    zIndex: zIndexVars.popover,
  },
  popup: {
    padding: spacingVars[1],
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    outline: "none",
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.md,
    color: colorVars.popoverForeground,
    minWidth: 200,
  },
  item: {
    borderRadius: radiusVars.md,
    gap: spacingVars[2],
    outline: "none",
    paddingInline: spacingVars[2],
    alignItems: "center",
    backgroundColor: {
      "[data-highlighted]": colorVars.accent,
      default: "transparent",
      ":hover": colorVars.muted,
    },
    color: colorVars.popoverForeground,
    cursor: "default",
    display: "flex",
    fontSize: fontSizeVars.sm,
    minHeight: controlHeightVars.md,
  },
});

export function ContextMenu(
  props: BasePropsWithChildren<ContextMenuPrimitive.Root.Props>
) {
  return <ContextMenuPrimitive.Root {...props} />;
}

export function ContextMenuTrigger(
  props: BasePropsWithChildren<ContextMenuPrimitive.Trigger.Props>
) {
  return <ContextMenuPrimitive.Trigger {...props} />;
}

export function ContextMenuItem(
  props: BasePropsWithChildren<ContextMenuPrimitive.Item.Props>
) {
  return (
    <ContextMenuPrimitive.Item {...props} {...stylex.props(styles.item)} />
  );
}

export function ContextMenuContent({
  children,
}: {
  children?: React.ReactNode;
}) {
  return (
    <ContextMenuPrimitive.Portal>
      <ContextMenuPrimitive.Positioner {...stylex.props(styles.positioner)}>
        <ContextMenuPrimitive.Popup {...stylex.props(styles.popup)}>
          {children}
        </ContextMenuPrimitive.Popup>
      </ContextMenuPrimitive.Positioner>
    </ContextMenuPrimitive.Portal>
  );
}

export { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu";
