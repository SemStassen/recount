import { Select as SelectPrimitive } from "@base-ui/react/select";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#base-props.ts";

import { focusStyles } from "../mixins.stylex.ts";
import {
  $boxShadow,
  $color,
  $controlHeight,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
  $zIndex,
} from "../tokens.stylex.ts";
import { Icons } from "./icons.tsx";

export { Select as SelectPrimitive } from "@base-ui/react/select";

const styles = stylex.create({
  groupLabel: {
    paddingBlock: $spacing[1.5],
    paddingInline: $spacing[2],
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontWeight: $fontWeight.medium,
  },
  trigger: {
    borderColor: {
      default: $color.input,
      ":hover": $color.borderStrong,
    },
    borderRadius: $radius.md,
    borderStyle: "solid",
    borderWidth: 1,
    gap: $spacing[2],
    overflow: "hidden",
    paddingBlock: $spacing[1],
    paddingInline: $spacing[2],
    alignItems: "center",
    backgroundColor: $color.background,
    color: $color.foreground,
    display: "flex",
    fontFamily: "inherit",
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
    justifyContent: "space-between",
    minHeight: $controlHeight.md,
  },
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
    minWidth: 180,
  },
  item: {
    borderRadius: $radius.md,
    gap: $spacing[2],
    paddingInline: $spacing[3],
    alignItems: "center",
    backgroundColor: {
      "[data-highlighted]": $color.accent,
      default: "transparent",
      ":hover": $color.muted,
    },
    color: $color.popoverForeground,
    cursor: "default",
    display: "flex",
    fontSize: $fontSize.sm,
    height: $spacing[8],
  },
  itemIndicator: {
    color: $color.foreground,
    display: "flex",
    marginLeft: "auto",
  },
});

export type SelectProps<
  Value,
  Multiple extends boolean | undefined = false,
> = BaseProps<
  Omit<SelectPrimitive.Root.Props<Value, Multiple>, "items"> & {
    items?: ReadonlyArray<{ label: React.ReactNode; value: Value }>;
  }
>;

export function Select<Value, Multiple extends boolean | undefined = false>(
  props: SelectProps<Value, Multiple>
) {
  return <SelectPrimitive.Root {...props} />;
}

export type SelectLabelProps = BaseProps<SelectPrimitive.Label.Props>;

export function SelectLabel(props: SelectLabelProps) {
  return <SelectPrimitive.Label {...props} />;
}

export type SelectTriggerProps = BaseProps<SelectPrimitive.Trigger.Props>;

export function SelectTrigger({ children, ...props }: SelectTriggerProps) {
  return (
    <SelectPrimitive.Trigger
      {...props}
      {...stylex.props(styles.trigger, focusStyles.insetRing)}
    >
      {children}
      <Icons.ChevronDown />
    </SelectPrimitive.Trigger>
  );
}

export type SelectValueProps = BaseProps<SelectPrimitive.Value.Props>;

export function SelectValue(props: SelectValueProps) {
  return <SelectPrimitive.Value {...props} />;
}

export type SelectIconProps = BaseProps<SelectPrimitive.Icon.Props>;

export function SelectIcon(props: SelectIconProps) {
  return <SelectPrimitive.Icon {...props} />;
}

export type SelectBackdropProps = BaseProps<SelectPrimitive.Backdrop.Props>;

export function SelectBackdrop(props: SelectBackdropProps) {
  return <SelectPrimitive.Backdrop {...props} />;
}

export type SelectPortalProps = BaseProps<SelectPrimitive.Portal.Props>;

export function SelectPortal(props: SelectPortalProps) {
  return <SelectPrimitive.Portal {...props} />;
}

export type SelectPositionerProps = BaseProps<SelectPrimitive.Positioner.Props>;

export function SelectPositioner(props: SelectPositionerProps) {
  return (
    <SelectPrimitive.Positioner
      {...props}
      {...stylex.props(styles.positioner)}
    />
  );
}

export type SelectPopupProps = BaseProps<SelectPrimitive.Popup.Props>;

export function SelectPopup(props: SelectPopupProps) {
  return <SelectPrimitive.Popup {...props} {...stylex.props(styles.popup)} />;
}

export type SelectListProps = BaseProps<SelectPrimitive.List.Props>;

export function SelectList(props: SelectListProps) {
  return <SelectPrimitive.List {...props} />;
}

export type SelectArrowProps = BaseProps<SelectPrimitive.Arrow.Props>;

export function SelectArrow(props: SelectArrowProps) {
  return <SelectPrimitive.Arrow {...props} />;
}

export type SelectItemProps = BaseProps<SelectPrimitive.Item.Props>;

export function SelectItem(props: SelectItemProps) {
  return <SelectPrimitive.Item {...props} {...stylex.props(styles.item)} />;
}

export type SelectItemTextProps = BaseProps<SelectPrimitive.ItemText.Props>;

export function SelectItemText(props: SelectItemTextProps) {
  return <SelectPrimitive.ItemText {...props} />;
}

export type SelectItemIndicatorProps = BaseProps<
  Omit<SelectPrimitive.ItemIndicator.Props, "children">
>;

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

export type SelectGroupProps = BaseProps<SelectPrimitive.Group.Props>;

export function SelectGroup(props: SelectGroupProps) {
  return <SelectPrimitive.Group {...props} />;
}

export type SelectGroupLabelProps = BaseProps<SelectPrimitive.GroupLabel.Props>;

export function SelectGroupLabel(props: SelectGroupLabelProps) {
  return (
    <SelectPrimitive.GroupLabel
      {...props}
      {...stylex.props(styles.groupLabel)}
    />
  );
}

export type SelectScrollUpArrowProps =
  BaseProps<SelectPrimitive.ScrollUpArrow.Props>;

export function SelectScrollUpArrow(props: SelectScrollUpArrowProps) {
  return <SelectPrimitive.ScrollUpArrow {...props} />;
}

export type SelectScrollDownArrowProps =
  BaseProps<SelectPrimitive.ScrollDownArrow.Props>;

export function SelectScrollDownArrow(props: SelectScrollDownArrowProps) {
  return <SelectPrimitive.ScrollDownArrow {...props} />;
}

export type SelectSeparatorProps = BaseProps<SelectPrimitive.Separator.Props>;

export function SelectSeparator(props: SelectSeparatorProps) {
  return <SelectPrimitive.Separator {...props} />;
}

export interface SelectContentProps {
  children?: React.ReactNode;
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
