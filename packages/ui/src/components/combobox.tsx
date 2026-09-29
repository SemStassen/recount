import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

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
import { Input } from "./input.tsx";

const styles = stylex.create({
  positioner: {
    isolation: "isolate",
    zIndex: zIndexVars.popover,
  },
  popup: {
    padding: spacingVars[1],
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    outline: "none",
    overflow: "hidden",
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.md,
    color: colorVars.popoverForeground,
    display: "flex",
    flexDirection: "column",
    maxHeight: 280,
    minWidth: 220,
  },
  trigger: {
    borderColor: {
      default: colorVars.input,
      ":hover": colorVars.borderStrong,
    },
    borderRadius: radiusVars.md,
    borderStyle: "solid",
    borderWidth: 1,
    gap: spacingVars[2],
    paddingInline: spacingVars[2],
    alignItems: "center",
    backgroundColor: colorVars.background,
    color: colorVars.foreground,
    display: "inline-flex",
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
    height: controlHeightVars.md,
  },
  item: {
    borderRadius: radiusVars.md,
    gap: spacingVars[2],
    overflow: "hidden",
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
    justifyContent: "space-between",
    minHeight: controlHeightVars.md,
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
    color: colorVars.foreground,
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
