import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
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
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.md,
    color: colorVars.popoverForeground,
    maxHeight: 280,
    minWidth: 220,
    overflowY: "auto",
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
  itemChildren: {
    flex: "1",
  },
  itemIndicator: {
    color: colorVars.foreground,
    display: "flex",
  },
});

type ComboboxProps<Value> = BaseProps<ComboboxPrimitive.Root.Props<Value>> & {
  children?: React.ReactNode;
};

export function Combobox<Value>(props: ComboboxProps<Value>) {
  return <ComboboxPrimitive.Root {...props} />;
}

interface ComboboxTriggerProps extends BaseProps<ComboboxPrimitive.Trigger.Props> {
  children?: React.ReactNode;
}

export function ComboboxTrigger(props: ComboboxTriggerProps) {
  return (
    <ComboboxPrimitive.Trigger {...props} {...stylex.props(styles.trigger)} />
  );
}

export function ComboboxInput(props: BaseProps<ComboboxPrimitive.Input.Props>) {
  return <ComboboxPrimitive.Input render={<Input />} {...props} />;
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

interface ComboboxEmptyProps extends BaseProps<ComboboxPrimitive.Empty.Props> {
  children?: React.ReactNode;
}

export function ComboboxEmpty(props: ComboboxEmptyProps) {
  return <ComboboxPrimitive.Empty {...props} {...stylex.props(styles.item)} />;
}

interface ComboboxListProps extends BaseProps<ComboboxPrimitive.List.Props> {
  children?: React.ReactNode;
}

export function ComboboxList(props: ComboboxListProps) {
  return <ComboboxPrimitive.List {...props} />;
}

interface ComboboxItemProps extends BaseProps<ComboboxPrimitive.Item.Props> {
  children?: React.ReactNode;
}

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
