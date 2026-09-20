import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#/base-props.ts";

import {
  boxShadowVars,
  colorVars,
  radiusVars,
  spacingVars,
  zIndexVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  positioner: {
    isolation: "isolate",
    zIndex: zIndexVars.popover,
  },
  popup: {
    padding: spacingVars[3],
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    outline: "none",
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.md,
    color: colorVars.popoverForeground,
    minWidth: 220,
  },
});

interface PopoverProps extends BaseProps<PopoverPrimitive.Root.Props> {
  children?: React.ReactNode;
}

export function Popover(props: PopoverProps) {
  return <PopoverPrimitive.Root {...props} />;
}

interface PopoverTriggerProps extends BaseProps<PopoverPrimitive.Trigger.Props> {
  children?: React.ReactNode;
}

export function PopoverTrigger(props: PopoverTriggerProps) {
  return <PopoverPrimitive.Trigger {...props} />;
}

export interface PopoverContentProps {
  children?: React.ReactNode;
  side?: PopoverPrimitive.Positioner.Props["side"];
  align?: PopoverPrimitive.Positioner.Props["align"];
  sideOffset?: PopoverPrimitive.Positioner.Props["sideOffset"];
  alignOffset?: PopoverPrimitive.Positioner.Props["alignOffset"];
}

export function PopoverContent({
  children,
  side = "bottom",
  align = "center",
  sideOffset = 4,
  alignOffset = 0,
}: PopoverContentProps) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        {...stylex.props(styles.positioner)}
      >
        <PopoverPrimitive.Popup {...stylex.props(styles.popup)}>
          {children}
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

interface PopoverTitleProps extends BaseProps<PopoverPrimitive.Title.Props> {
  children?: React.ReactNode;
}

export function PopoverTitle(props: PopoverTitleProps) {
  return <PopoverPrimitive.Title {...props} />;
}

interface PopoverDescriptionProps extends BaseProps<PopoverPrimitive.Description.Props> {
  children?: React.ReactNode;
}

export function PopoverDescription(props: PopoverDescriptionProps) {
  return <PopoverPrimitive.Description {...props} />;
}

export { Popover as PopoverPrimitive } from "@base-ui/react/popover";
