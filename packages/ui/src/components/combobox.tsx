import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#/base-props.ts";

import {
  boxShadowVars,
  colorVars,
  radiusVars,
  spacingVars,
  zIndexVars,
} from "./../tokens.stylex.ts";
import { Icons } from "./icons.tsx";
import { Input } from "./input.tsx";

const styles = stylex.create({
  positioner: {
    zIndex: zIndexVars.popover,
    isolation: "isolate",
  },
  popup: {
    backgroundColor: colorVars.popover,
    borderStyle: "solid",
    borderWidth: "0.5px",
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    boxShadow: boxShadowVars.md,
  },
  item: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacingVars[2],
    overflow: "hidden",
    paddingInline: spacingVars[1.5],
  },
  itemChildren: {
    flex: "1",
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
  return <ComboboxPrimitive.Trigger {...props} />;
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
  align = "center",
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
  return <ComboboxPrimitive.Empty {...props} />;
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
      <ComboboxPrimitive.ItemIndicator render={<Icons.Check />} />
    </ComboboxPrimitive.Item>
  );
}

export { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
