import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import * as stylex from "@stylexjs/stylex";

import type { BasePropsWithChildren } from "#/base-props.ts";

import {
  boxShadowVars,
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
  zIndexVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  backdrop: {
    inset: 0,
    backgroundColor: "rgb(7 11 18 / 0.4)",
    position: "fixed",
    zIndex: zIndexVars.popover,
  },
  viewport: {
    inset: 0,
    pointerEvents: "none",
    position: "fixed",
    zIndex: zIndexVars.popover,
  },
  popup: {
    padding: spacingVars[4],
    borderColor: colorVars.border,
    borderRadius: `${radiusVars.xl} ${radiusVars.xl} 0 0`,
    borderStyle: "solid",
    borderWidth: 1,
    marginInline: "auto",
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.lg,
    color: colorVars.popoverForeground,
    pointerEvents: "auto",
    position: "absolute",
    bottom: 0,
    left: 0,
    maxHeight: "85vh",
    maxWidth: 640,
    right: 0,
    width: "100%",
  },
  title: {
    fontSize: fontSizeVars.md,
    fontWeight: fontWeightVars.semibold,
  },
  description: {
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
  },
});

export function Drawer(
  props: BasePropsWithChildren<DrawerPrimitive.Root.Props>
) {
  return <DrawerPrimitive.Root {...props} />;
}

export function DrawerTrigger(
  props: BasePropsWithChildren<DrawerPrimitive.Trigger.Props>
) {
  return <DrawerPrimitive.Trigger {...props} />;
}

export function DrawerClose(
  props: BasePropsWithChildren<DrawerPrimitive.Close.Props>
) {
  return <DrawerPrimitive.Close {...props} />;
}

export function DrawerTitle(
  props: BasePropsWithChildren<DrawerPrimitive.Title.Props>
) {
  return <DrawerPrimitive.Title {...props} {...stylex.props(styles.title)} />;
}

export function DrawerDescription(
  props: BasePropsWithChildren<DrawerPrimitive.Description.Props>
) {
  return (
    <DrawerPrimitive.Description
      {...props}
      {...stylex.props(styles.description)}
    />
  );
}

export function DrawerContent({ children }: { children?: React.ReactNode }) {
  return (
    <DrawerPrimitive.Portal>
      <DrawerPrimitive.Backdrop {...stylex.props(styles.backdrop)} />
      <DrawerPrimitive.Viewport {...stylex.props(styles.viewport)}>
        <DrawerPrimitive.Popup {...stylex.props(styles.popup)}>
          {children}
        </DrawerPrimitive.Popup>
      </DrawerPrimitive.Viewport>
    </DrawerPrimitive.Portal>
  );
}

export { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
