import { NavigationMenu as NavigationMenuPrimitive } from "@base-ui/react/navigation-menu";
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
  list: {
    margin: 0,
    padding: 0,
    gap: spacingVars[1],
    listStyle: "none",
    alignItems: "center",
    display: "flex",
  },
  trigger: {
    borderRadius: radiusVars.md,
    borderWidth: 0,
    paddingInline: spacingVars[2],
    backgroundColor: {
      "[data-popup-open]": colorVars.muted,
      default: "transparent",
      ":hover": colorVars.muted,
    },
    color: colorVars.foreground,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    minHeight: 32,
  },
  positioner: {
    zIndex: zIndexVars.popover,
  },
  popup: {
    padding: spacingVars[3],
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.md,
    color: colorVars.popoverForeground,
    minWidth: 280,
  },
  link: {
    textDecoration: "none",
    color: colorVars.foreground,
  },
});

export function NavigationMenu<Value>(
  props: BasePropsWithChildren<NavigationMenuPrimitive.Root.Props<Value>>
) {
  return <NavigationMenuPrimitive.Root {...props} />;
}

export function NavigationMenuList(
  props: BasePropsWithChildren<NavigationMenuPrimitive.List.Props>
) {
  return (
    <NavigationMenuPrimitive.List {...props} {...stylex.props(styles.list)} />
  );
}

export const NavigationMenuItem = NavigationMenuPrimitive.Item;

export function NavigationMenuTrigger(
  props: BasePropsWithChildren<NavigationMenuPrimitive.Trigger.Props>
) {
  return (
    <NavigationMenuPrimitive.Trigger
      {...props}
      {...stylex.props(styles.trigger)}
    />
  );
}

export function NavigationMenuLink(
  props: BasePropsWithChildren<NavigationMenuPrimitive.Link.Props>
) {
  return (
    <NavigationMenuPrimitive.Link {...props} {...stylex.props(styles.link)} />
  );
}

export function NavigationMenuContent({
  children,
}: {
  children?: React.ReactNode;
}) {
  return (
    <NavigationMenuPrimitive.Portal>
      <NavigationMenuPrimitive.Positioner {...stylex.props(styles.positioner)}>
        <NavigationMenuPrimitive.Popup {...stylex.props(styles.popup)}>
          {children}
        </NavigationMenuPrimitive.Popup>
      </NavigationMenuPrimitive.Positioner>
    </NavigationMenuPrimitive.Portal>
  );
}

export { NavigationMenu as NavigationMenuPrimitive } from "@base-ui/react/navigation-menu";
