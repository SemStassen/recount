import { Select as SelectPrimitive } from "@base-ui/react/select";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#/base-props.ts";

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
  trigger: {
    borderColor: {
      default: colorVars.input,
      ":hover": colorVars.borderStrong,
    },
    borderRadius: radiusVars.md,
    borderStyle: "solid",
    borderWidth: 1,
    gap: spacingVars[2],
    overflow: "hidden",
    paddingBlock: spacingVars[1],
    paddingInline: spacingVars[2],
    alignItems: "center",
    backgroundColor: colorVars.background,
    color: colorVars.foreground,
    display: "flex",
    fontFamily: "inherit",
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    justifyContent: "space-between",
    outlineColor: {
      default: "transparent",
      ":focus-visible": colorVars.ring,
    },
    outlineOffset: -1,
    outlineStyle: "solid",
    outlineWidth: 2,
    minHeight: controlHeightVars.md,
  },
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
    minWidth: 180,
  },
  item: {
    borderRadius: radiusVars.md,
    gap: spacingVars[2],
    paddingInline: spacingVars[3],
    alignItems: "center",
    backgroundColor: {
      "[data-highlighted]": colorVars.accent,
      default: "transparent",
      ":hover": colorVars.muted,
    },
    color: colorVars.popoverForeground,
    cursor: "default",
    display: "flex",
    flexDirection: "row",
    fontSize: fontSizeVars.sm,
    height: spacingVars[8],
  },
  itemIndicator: {
    color: colorVars.foreground,
    display: "flex",
    marginLeft: "auto",
  },
});

export interface SelectProps<Value> extends BaseProps<
  SelectPrimitive.Root.Props<Value>
> {
  children?: React.ReactNode;
}

export function Select<Value>(props: SelectProps<Value>) {
  return <SelectPrimitive.Root {...props} />;
}

export interface SelectLabelProps extends BaseProps<SelectPrimitive.Label.Props> {
  children?: React.ReactNode;
}

export function SelectLabel(props: SelectLabelProps) {
  return <SelectPrimitive.Label {...props} />;
}

export interface SelectTriggerProps extends BaseProps<SelectPrimitive.Trigger.Props> {
  children?: React.ReactNode;
}

export function SelectTrigger(props: SelectTriggerProps) {
  return (
    <SelectPrimitive.Trigger {...props} {...stylex.props(styles.trigger)} />
  );
}

export interface SelectValueProps extends BaseProps<SelectPrimitive.Value.Props> {
  children?: React.ReactNode;
}

export function SelectValue(props: SelectValueProps) {
  return <SelectPrimitive.Value {...props} />;
}

export interface SelectIconProps extends BaseProps<SelectPrimitive.Icon.Props> {
  children?: React.ReactNode;
}

export function SelectIcon(props: SelectIconProps) {
  return <SelectPrimitive.Icon {...props} />;
}

export type SelectBackdropProps = BaseProps<SelectPrimitive.Backdrop.Props>;

export function SelectBackdrop(props: SelectBackdropProps) {
  return <SelectPrimitive.Backdrop {...props} />;
}

export interface SelectPortalProps extends BaseProps<SelectPrimitive.Portal.Props> {
  children?: React.ReactNode;
}

export function SelectPortal(props: SelectPortalProps) {
  return <SelectPrimitive.Portal {...props} />;
}

export interface SelectPositionerProps extends BaseProps<SelectPrimitive.Positioner.Props> {
  children?: React.ReactNode;
}

export function SelectPositioner(props: SelectPositionerProps) {
  return (
    <SelectPrimitive.Positioner
      {...props}
      {...stylex.props(styles.positioner)}
    />
  );
}

export interface SelectPopupProps extends BaseProps<SelectPrimitive.Popup.Props> {
  children?: React.ReactNode;
}

export function SelectPopup(props: SelectPopupProps) {
  return <SelectPrimitive.Popup {...props} {...stylex.props(styles.popup)} />;
}

export interface SelectListProps extends BaseProps<SelectPrimitive.List.Props> {
  children?: React.ReactNode;
}

export function SelectList(props: SelectListProps) {
  return <SelectPrimitive.List {...props} />;
}

export interface SelectArrowProps extends BaseProps<SelectPrimitive.Arrow.Props> {
  children?: React.ReactNode;
}

export function SelectArrow(props: SelectArrowProps) {
  return <SelectPrimitive.Arrow {...props} />;
}

export interface SelectItemProps extends BaseProps<SelectPrimitive.Item.Props> {
  children?: React.ReactNode;
}

export function SelectItem(props: SelectItemProps) {
  return <SelectPrimitive.Item {...props} {...stylex.props(styles.item)} />;
}

export interface SelectItemTextProps extends BaseProps<SelectPrimitive.ItemText.Props> {
  children?: React.ReactNode;
}

export function SelectItemText(props: SelectItemTextProps) {
  return <SelectPrimitive.ItemText {...props} />;
}

export type SelectItemIndicatorProps =
  BaseProps<SelectPrimitive.ItemIndicator.Props>;

export function SelectItemIndicator(props: SelectItemIndicatorProps) {
  return (
    <SelectPrimitive.ItemIndicator
      {...props}
      {...stylex.props(styles.itemIndicator)}
    >
      <Icons.Check />
    </SelectPrimitive.ItemIndicator>
  );
}

export interface SelectGroupProps extends BaseProps<SelectPrimitive.Group.Props> {
  children?: React.ReactNode;
}

export function SelectGroup(props: SelectGroupProps) {
  return <SelectPrimitive.Group {...props} />;
}

export interface SelectGroupLabelProps extends BaseProps<SelectPrimitive.GroupLabel.Props> {
  children?: React.ReactNode;
}

export function SelectGroupLabel(props: SelectGroupLabelProps) {
  return <SelectPrimitive.GroupLabel {...props} />;
}

export interface SelectScrollUpArrowProps extends BaseProps<SelectPrimitive.ScrollUpArrow.Props> {
  children?: React.ReactNode;
}

export function SelectScrollUpArrow(props: SelectScrollUpArrowProps) {
  return <SelectPrimitive.ScrollUpArrow {...props} />;
}

export interface SelectScrollDownArrowProps extends BaseProps<SelectPrimitive.ScrollDownArrow.Props> {
  children?: React.ReactNode;
}

export function SelectScrollDownArrow(props: SelectScrollDownArrowProps) {
  return <SelectPrimitive.ScrollDownArrow {...props} />;
}

export type SelectSeparatorProps = BaseProps<SelectPrimitive.Separator.Props>;

export function SelectSeparator(props: SelectSeparatorProps) {
  return <SelectPrimitive.Separator {...props} />;
}

export interface SelectContentProps {
  children: React.ReactNode;
  align?: SelectPrimitive.Positioner.Props["align"];
  alignOffset?: SelectPrimitive.Positioner.Props["alignOffset"];
  side?: SelectPrimitive.Positioner.Props["side"];
  sideOffset?: SelectPrimitive.Positioner.Props["sideOffset"];
}

export function SelectContent({
  children,
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
}: SelectContentProps) {
  return (
    <SelectPortal>
      <SelectPositioner
        alignItemWithTrigger={false}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
      >
        <SelectPopup>
          <SelectList>{children}</SelectList>
        </SelectPopup>
      </SelectPositioner>
    </SelectPortal>
  );
}

export { Select as SelectPrimitive } from "@base-ui/react/select";
