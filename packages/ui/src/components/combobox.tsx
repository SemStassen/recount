import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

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
import { InputGroupInput } from "./input-group.tsx";

export { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";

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
    overflow: "hidden",
    backgroundColor: $color.popover,
    boxShadow: $boxShadow.md,
    color: $color.popoverForeground,
    display: "flex",
    flexDirection: "column",
    maxHeight: 280,
    minWidth: "max(220px, var(--anchor-width))",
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
    color: {
      "[data-placeholder]": $color.mutedForeground,
      default: $color.foreground,
    },
    display: "inline-flex",
    fontFamily: "inherit",
    fontSize: $fontSize.sm,
    fontWeight: {
      "[data-placeholder]": $fontWeight.regular,
      default: $fontWeight.medium,
    },
    height: $controlHeight.md,
  },
  icon: {
    display: "flex",
    marginInlineStart: "auto",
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
  search: {
    gap: $spacing[2],
    marginInline: `calc(-1 * ${$spacing[1]})`,
    paddingInline: $spacing[3],
    alignItems: "center",
    color: $color.mutedForeground,
    display: "flex",
    flexShrink: 0,
    fontSize: $fontSize.sm,
    borderBottomColor: $color.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    height: $controlHeight.md,
    marginBottom: $spacing[1],
    marginTop: `calc(-1 * ${$spacing[1]})`,
  },
  groupLabel: {
    paddingBlock: $spacing[1.5],
    paddingInline: $spacing[2],
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontWeight: $fontWeight.medium,
  },
  itemChildren: {
    flex: "1",
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
  itemIcon: {
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
    justifyContent: "center",
    width: 20,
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
      {...stylex.props(styles.trigger, focusStyles.insetRing, xstyle)}
    />
  );
}

export type ComboboxValueProps = BaseProps<ComboboxPrimitive.Value.Props>;

export function ComboboxValue(props: ComboboxValueProps) {
  return <ComboboxPrimitive.Value {...props} />;
}

type ComboboxIconProps = BaseProps<ComboboxPrimitive.Icon.Props>;

export function ComboboxIcon(props: ComboboxIconProps) {
  return (
    <ComboboxPrimitive.Icon
      render={<Icons.ChevronDown />}
      {...props}
      {...stylex.props(styles.icon)}
    />
  );
}

type ComboboxInputGroupProps = BaseProps<ComboboxPrimitive.InputGroup.Props>;

/** The search row at the top of the popup. */
export function ComboboxInputGroup(props: ComboboxInputGroupProps) {
  return (
    <ComboboxPrimitive.InputGroup {...props} {...stylex.props(styles.search)} />
  );
}

type ComboboxInputProps = BaseProps<
  Omit<ComboboxPrimitive.Input.Props, "children">
>;

export function ComboboxInput(props: ComboboxInputProps) {
  return <ComboboxPrimitive.Input render={<InputGroupInput />} {...props} />;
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

type ComboboxGroupProps = BaseProps<ComboboxPrimitive.Group.Props>;

export function ComboboxGroup(props: ComboboxGroupProps) {
  return <ComboboxPrimitive.Group {...props} />;
}

type ComboboxGroupLabelProps = BaseProps<ComboboxPrimitive.GroupLabel.Props>;

export function ComboboxGroupLabel(props: ComboboxGroupLabelProps) {
  return (
    <ComboboxPrimitive.GroupLabel
      {...props}
      {...stylex.props(styles.groupLabel)}
    />
  );
}

type ComboboxItemIconProps = BaseProps<React.ComponentProps<"span">>;

/** Gives every item's icon the same width, so labels line up whatever the icon's size. */
export function ComboboxItemIcon(props: ComboboxItemIconProps) {
  return <span {...props} {...stylex.props(styles.itemIcon)} />;
}

export const ComboboxCollection = ComboboxPrimitive.Collection;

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
