import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import {
  boxShadowVars,
  colorVars,
  controlHeightVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
  zIndexVars,
} from "../tokens.stylex.ts";
import { Icons } from "./icons.tsx";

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
    color: {
      "[data-disabled]": colorVars.mutedForeground,
      default: colorVars.popoverForeground,
    },
    cursor: "default",
    display: "flex",
    fontSize: fontSizeVars.sm,
    minHeight: controlHeightVars.md,
  },
  label: {
    paddingBlock: spacingVars[1.5],
    paddingInline: spacingVars[2],
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.xs,
    fontWeight: fontWeightVars.semibold,
  },
  separator: {
    marginBlock: spacingVars[1],
    backgroundColor: colorVars.border,
    height: 1,
  },
  itemIndicator: {
    color: colorVars.primary,
    display: "flex",
  },
});

export function Menu(props: BasePropsWithChildren<MenuPrimitive.Root.Props>) {
  return <MenuPrimitive.Root {...props} />;
}

export function MenuTrigger(
  props: BasePropsWithChildren<MenuPrimitive.Trigger.Props>
) {
  return <MenuPrimitive.Trigger {...props} />;
}

export interface MenuContentProps {
  children?: React.ReactNode;
  side?: MenuPrimitive.Positioner.Props["side"];
  align?: MenuPrimitive.Positioner.Props["align"];
  sideOffset?: MenuPrimitive.Positioner.Props["sideOffset"];
  alignOffset?: MenuPrimitive.Positioner.Props["alignOffset"];
}

export function MenuContent({
  children,
  side = "bottom",
  align = "start",
  sideOffset = 4,
  alignOffset = 0,
}: MenuContentProps) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        {...stylex.props(styles.positioner)}
      >
        <MenuPrimitive.Popup {...stylex.props(styles.popup)}>
          {children}
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

export function MenuItem(
  props: BasePropsWithChildren<MenuPrimitive.Item.Props>
) {
  return <MenuPrimitive.Item {...props} {...stylex.props(styles.item)} />;
}

export function MenuLinkItem(
  props: BasePropsWithChildren<MenuPrimitive.LinkItem.Props>
) {
  return <MenuPrimitive.LinkItem {...props} {...stylex.props(styles.item)} />;
}

export function MenuCheckboxItem({
  children,
  ...props
}: BaseProps<MenuPrimitive.CheckboxItem.Props> & {
  children?: React.ReactNode;
}) {
  return (
    <MenuPrimitive.CheckboxItem {...props} {...stylex.props(styles.item)}>
      <MenuPrimitive.CheckboxItemIndicator
        {...stylex.props(styles.itemIndicator)}
      >
        <Icons.Check />
      </MenuPrimitive.CheckboxItemIndicator>
      {children}
    </MenuPrimitive.CheckboxItem>
  );
}

export function MenuRadioGroup(
  props: BasePropsWithChildren<MenuPrimitive.RadioGroup.Props>
) {
  return <MenuPrimitive.RadioGroup {...props} />;
}

export function MenuRadioItem({
  children,
  ...props
}: BaseProps<MenuPrimitive.RadioItem.Props> & { children?: React.ReactNode }) {
  return (
    <MenuPrimitive.RadioItem {...props} {...stylex.props(styles.item)}>
      <MenuPrimitive.RadioItemIndicator {...stylex.props(styles.itemIndicator)}>
        •
      </MenuPrimitive.RadioItemIndicator>
      {children}
    </MenuPrimitive.RadioItem>
  );
}

export function MenuGroup(
  props: BasePropsWithChildren<MenuPrimitive.Group.Props>
) {
  return <MenuPrimitive.Group {...props} />;
}

export function MenuGroupLabel(
  props: BasePropsWithChildren<MenuPrimitive.GroupLabel.Props>
) {
  return (
    <MenuPrimitive.GroupLabel {...props} {...stylex.props(styles.label)} />
  );
}

export function MenuSeparator(props: BaseProps<MenuPrimitive.Separator.Props>) {
  return (
    <MenuPrimitive.Separator {...props} {...stylex.props(styles.separator)} />
  );
}

export const MenuSubmenu = MenuPrimitive.SubmenuRoot;

export function MenuSubmenuTrigger(
  props: BasePropsWithChildren<MenuPrimitive.SubmenuTrigger.Props>
) {
  return (
    <MenuPrimitive.SubmenuTrigger {...props} {...stylex.props(styles.item)} />
  );
}

export { Menu as MenuPrimitive } from "@base-ui/react/menu";
