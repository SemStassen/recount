import { Select as SelectPrimitive } from "@base-ui/react/select";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#/base-props.ts";

import {
  colorVars,
  controlHeightVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "../tokens.stylex.ts";
import { Icons } from "./icons.tsx";

const styles = stylex.create({
  trigger: {
    backgroundColor: "transparent",
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    color: colorVars.foreground,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    display: "flex",
    alignItems: "center",
    overflow: "hidden",
    minHeight: controlHeightVars.md,
    paddingInline: spacingVars[2],
    paddingBlock: spacingVars[1],
  },
  popup: {
    backgroundColor: colorVars.background,
    borderColor: colorVars.border,
    borderStyle: "solid",
    borderWidth: "0.5px",
    borderRadius: radiusVars.lg,
  },
  item: {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    gap: spacingVars[2],
    paddingInline: spacingVars[3],
    height: spacingVars[8],
    borderRadius: radiusVars.md,
    backgroundColor: {
      ":focus": colorVars.accent,
    },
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

export interface SelectBackdropProps extends BaseProps<SelectPrimitive.Backdrop.Props> {
  children?: React.ReactNode;
}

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
  return <SelectPrimitive.Positioner {...props} />;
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

export interface SelectItemIndicatorProps extends BaseProps<SelectPrimitive.ItemIndicator.Props> {
  children?: React.ReactNode;
}

export function SelectItemIndicator(props: SelectItemIndicatorProps) {
  return (
    <SelectPrimitive.ItemIndicator {...props}>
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

export interface SelectSeparatorProps extends BaseProps<SelectPrimitive.Separator.Props> {
  children?: React.ReactNode;
}

export function SelectSeparator(props: SelectSeparatorProps) {
  return <SelectPrimitive.Separator {...props} />;
}

export interface SelectContentProps {
  children: React.ReactNode;
  align: SelectPrimitive.Positioner.Props["align"];
  alignOffset: SelectPrimitive.Positioner.Props["alignOffset"];
  side: SelectPrimitive.Positioner.Props["side"];
  sideOffset: SelectPrimitive.Positioner.Props["sideOffset"];
}

export function SelectContent({
  children,
  align = "center",
  alignOffset = 4,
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
