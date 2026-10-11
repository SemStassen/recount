import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import {
  $boxShadow,
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
  $zIndex,
} from "../tokens.stylex.ts";
import { Icons } from "./icons.tsx";

const styles = stylex.create({
  positioner: {
    zIndex: $zIndex.overlay,
  },
  popup: {
    padding: $spacing[1],
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: 1,
    outline: "none",
    backgroundColor: $color.popover,
    boxShadow: $boxShadow.md,
    color: $color.popoverForeground,
    maxHeight: "var(--available-height)",
    minWidth: 180,
    overflowY: "auto",
  },
  item: {
    borderRadius: $radius.md,
    gap: $spacing[2],
    outline: "none",
    paddingBlock: $spacing[1.5],
    paddingInline: $spacing[2],
    textDecoration: "none",
    alignItems: "center",
    backgroundColor: {
      "[data-highlighted]": $color.accent,
      default: "transparent",
    },
    color: $color.popoverForeground,
    cursor: "default",
    display: "flex",
    fontSize: $fontSize.sm,
    justifyContent: "space-between",
    opacity: {
      "[data-disabled]": 0.5,
      default: 1,
    },
    userSelect: "none",
  },
  groupLabel: {
    paddingBlock: $spacing[1.5],
    paddingInline: $spacing[2],
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontWeight: $fontWeight.medium,
  },
  separator: {
    marginBlock: $spacing[1],
    backgroundColor: $color.border,
    height: 1,
  },
});

export type MenuProps<Payload = unknown> = BaseProps<
  MenuPrimitive.Root.Props<Payload>
>;

export function Menu<Payload = unknown>(props: MenuProps<Payload>) {
  return <MenuPrimitive.Root {...props} />;
}

export type MenuTriggerProps<Payload = unknown> = BaseProps<
  MenuPrimitive.Trigger.Props<Payload>
>;

export function MenuTrigger<Payload = unknown>({
  children,
  ...props
}: MenuTriggerProps<Payload>) {
  return (
    <MenuPrimitive.Trigger {...props}>
      {children}
      <Icons.ChevronDown />
    </MenuPrimitive.Trigger>
  );
}

export interface MenuContentProps
  extends BaseProps<MenuPrimitive.Popup.Props>, StyleXProps {
  align?: MenuPrimitive.Positioner.Props["align"];
  alignOffset?: MenuPrimitive.Positioner.Props["alignOffset"];
  side?: MenuPrimitive.Positioner.Props["side"];
  sideOffset?: MenuPrimitive.Positioner.Props["sideOffset"];
}

export function MenuContent({
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  xstyle,
  ...props
}: MenuContentProps) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        {...stylex.props(styles.positioner)}
      >
        <MenuPrimitive.Popup
          {...props}
          {...stylex.props(styles.popup, xstyle)}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

export type MenuSubmenuProps = BaseProps<MenuPrimitive.SubmenuRoot.Props>;

export function MenuSubmenu(props: MenuSubmenuProps) {
  return <MenuPrimitive.SubmenuRoot {...props} />;
}

export interface MenuSubmenuTriggerProps
  extends BaseProps<MenuPrimitive.SubmenuTrigger.Props>, StyleXProps {}

export function MenuSubmenuTrigger({
  children,
  xstyle,
  ...props
}: MenuSubmenuTriggerProps) {
  return (
    <MenuPrimitive.SubmenuTrigger
      {...props}
      {...stylex.props(styles.item, xstyle)}
    >
      {children}
      <Icons.ChevronRight />
    </MenuPrimitive.SubmenuTrigger>
  );
}

export type MenuSubmenuContentProps = MenuContentProps;

export function MenuSubmenuContent({
  side = "right",
  ...props
}: MenuSubmenuContentProps) {
  return <MenuContent {...props} side={side} />;
}

export interface MenuItemProps
  extends BaseProps<MenuPrimitive.Item.Props>, StyleXProps {}

export function MenuItem({ xstyle, ...props }: MenuItemProps) {
  return (
    <MenuPrimitive.Item {...props} {...stylex.props(styles.item, xstyle)} />
  );
}

export type MenuRadioGroupProps = BaseProps<MenuPrimitive.RadioGroup.Props>;

export function MenuRadioGroup(props: MenuRadioGroupProps) {
  return <MenuPrimitive.RadioGroup {...props} />;
}

export interface MenuRadioItemProps
  extends BaseProps<MenuPrimitive.RadioItem.Props>, StyleXProps {}

export function MenuRadioItem({
  children,
  xstyle,
  ...props
}: MenuRadioItemProps) {
  return (
    <MenuPrimitive.RadioItem {...props} {...stylex.props(styles.item, xstyle)}>
      {children}
      <MenuPrimitive.RadioItemIndicator>
        <Icons.Check />
      </MenuPrimitive.RadioItemIndicator>
    </MenuPrimitive.RadioItem>
  );
}

export interface MenuLinkItemProps
  extends BaseProps<MenuPrimitive.LinkItem.Props>, StyleXProps {}

export function MenuLinkItem({ xstyle, ...props }: MenuLinkItemProps) {
  return (
    <MenuPrimitive.LinkItem {...props} {...stylex.props(styles.item, xstyle)} />
  );
}

export type MenuGroupProps = BaseProps<MenuPrimitive.Group.Props>;

export function MenuGroup(props: MenuGroupProps) {
  return <MenuPrimitive.Group {...props} />;
}

export interface MenuGroupLabelProps
  extends BaseProps<MenuPrimitive.GroupLabel.Props>, StyleXProps {}

export function MenuGroupLabel({ xstyle, ...props }: MenuGroupLabelProps) {
  return (
    <MenuPrimitive.GroupLabel
      {...props}
      {...stylex.props(styles.groupLabel, xstyle)}
    />
  );
}

export interface MenuSeparatorProps
  extends
    BaseProps<Omit<MenuPrimitive.Separator.Props, "orientation">>,
    StyleXProps {}

export function MenuSeparator({ xstyle, ...props }: MenuSeparatorProps) {
  return (
    <MenuPrimitive.Separator
      {...props}
      {...stylex.props(styles.separator, xstyle)}
    />
  );
}

export { Menu as MenuPrimitive } from "@base-ui/react/menu";
