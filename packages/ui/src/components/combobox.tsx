import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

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
import { Input } from "./input.tsx";

const styles = stylex.create({
  positioner: {
    isolation: "isolate",
    zIndex: $zIndex.popover,
  },
  popup: {
    padding: $spacing[1],
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: 1,
    outline: "none",
    overflow: "hidden",
    backgroundColor: $color.popover,
    boxShadow: $boxShadow.md,
    color: $color.popoverForeground,
    display: "flex",
    flexDirection: "column",
    maxHeight: 280,
    minWidth: 220,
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
    paddingInline: $spacing[2],
    alignItems: "center",
    backgroundColor: $color.background,
    color: $color.foreground,
    display: "inline-flex",
    fontFamily: "inherit",
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
    justifyContent: "space-between",
    outlineColor: {
      default: "transparent",
      ":focus-visible": $color.ring,
    },
    outlineOffset: -1,
    outlineStyle: "solid",
    outlineWidth: 2,
    height: $controlHeight.md,
  },
  item: {
    borderRadius: $radius.md,
    gap: $spacing[2],
    overflow: "hidden",
    paddingInline: $spacing[2],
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
    justifyContent: "space-between",
    minHeight: $controlHeight.md,
  },
  list: {
    flex: "1",
    minHeight: 0,
    overflowY: "auto",
  },
  input: {
    flexShrink: 0,
  },
  itemChildren: {
    flex: "1",
  },
  itemIndicator: {
    color: $color.foreground,
    display: "flex",
  },
});

export type { ComboboxItemCollection } from "@base-ui/react/combobox";

export const { createItems } = ComboboxPrimitive;

export type ComboboxProps<
  Value,
  Multiple extends boolean | undefined = false,
  Item = Value,
> = BaseProps<ComboboxPrimitive.Root.Props<Value, Multiple, Item>>;

export function Combobox<
  Value,
  Multiple extends boolean | undefined = false,
  Item = Value,
>(props: ComboboxProps<Value, Multiple, Item>) {
  return <ComboboxPrimitive.Root {...props} />;
}

export type ComboboxTriggerProps = BaseProps<ComboboxPrimitive.Trigger.Props> &
  StyleXProps;

export function ComboboxTrigger({ xstyle, ...props }: ComboboxTriggerProps) {
  return (
    <ComboboxPrimitive.Trigger
      {...props}
      {...stylex.props(styles.trigger, xstyle)}
    />
  );
}

export type ComboboxValueProps = BaseProps<ComboboxPrimitive.Value.Props>;

export function ComboboxValue(props: ComboboxValueProps) {
  return <ComboboxPrimitive.Value {...props} />;
}

type ComboboxInputProps = BaseProps<
  Omit<ComboboxPrimitive.Input.Props, "children">
>;

export function ComboboxInput(props: ComboboxInputProps) {
  return (
    <ComboboxPrimitive.Input
      render={<Input xstyle={styles.input} />}
      {...props}
    />
  );
}

export interface ComboboxContentProps {
  children?: React.ReactNode;
  side?: ComboboxPrimitive.Positioner.Props["side"];
  align?: ComboboxPrimitive.Positioner.Props["align"];
  sideOffset?: ComboboxPrimitive.Positioner.Props["sideOffset"];
  alignOffset?: ComboboxPrimitive.Positioner.Props["alignOffset"];
}

export function ComboboxContent({
  children,
  side = "bottom",
  align = "start",
  sideOffset = 4,
  alignOffset = 0,
}: ComboboxContentProps) {
  return (
    <ComboboxPrimitive.Portal>
      <ComboboxPrimitive.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        {...stylex.props(styles.positioner)}
      >
        <ComboboxPrimitive.Popup {...stylex.props(styles.popup)}>
          {children}
        </ComboboxPrimitive.Popup>
      </ComboboxPrimitive.Positioner>
    </ComboboxPrimitive.Portal>
  );
}

type ComboboxEmptyProps = BaseProps<ComboboxPrimitive.Empty.Props>;

export function ComboboxEmpty({ children, ...props }: ComboboxEmptyProps) {
  return (
    <ComboboxPrimitive.Empty {...props}>
      <div {...stylex.props(styles.item)}>{children}</div>
    </ComboboxPrimitive.Empty>
  );
}

type ComboboxListProps = BaseProps<ComboboxPrimitive.List.Props>;

export function ComboboxList(props: ComboboxListProps) {
  return <ComboboxPrimitive.List {...props} {...stylex.props(styles.list)} />;
}

export type ComboboxItemProps = BaseProps<ComboboxPrimitive.Item.Props>;

export function ComboboxItem({ children, ...props }: ComboboxItemProps) {
  return (
    <ComboboxPrimitive.Item {...props} {...stylex.props(styles.item)}>
      <span {...stylex.props(styles.itemChildren)}>{children}</span>
      <ComboboxPrimitive.ItemIndicator
        {...stylex.props(styles.itemIndicator)}
        render={<Icons.Check />}
      />
    </ComboboxPrimitive.Item>
  );
}

export { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
