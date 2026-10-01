import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import {
  colorVars,
  fontSizeVars,
  radiusVars,
  spacingVars,
  zIndexVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  positioner: {
    zIndex: zIndexVars.popover,
  },
  popup: {
    borderRadius: radiusVars.md,
    paddingBlock: spacingVars[1],
    paddingInline: spacingVars[2],
    backgroundColor: colorVars.foreground,
    color: colorVars.background,
    fontSize: fontSizeVars.xs,
  },
});

export type TooltipProps = BaseProps<TooltipPrimitive.Root.Props>;

export function Tooltip(props: TooltipProps) {
  return <TooltipPrimitive.Root {...props} />;
}

export type TooltipTriggerProps = BaseProps<TooltipPrimitive.Trigger.Props> &
  StyleXProps;

export function TooltipTrigger({ xstyle, ...props }: TooltipTriggerProps) {
  return <TooltipPrimitive.Trigger {...props} {...stylex.props(xstyle)} />;
}

export type TooltipProviderProps = BaseProps<TooltipPrimitive.Provider.Props>;

export function TooltipProvider(props: TooltipProviderProps) {
  return <TooltipPrimitive.Provider {...props} />;
}

export interface TooltipContentProps {
  children?: React.ReactNode;
  align?: TooltipPrimitive.Positioner.Props["align"];
  alignOffset?: TooltipPrimitive.Positioner.Props["alignOffset"];
  side?: TooltipPrimitive.Positioner.Props["side"];
  sideOffset?: TooltipPrimitive.Positioner.Props["sideOffset"];
}

export function TooltipContent({
  children,
  align = "center",
  alignOffset = 0,
  side = "top",
  sideOffset = 8,
}: TooltipContentProps) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        {...stylex.props(styles.positioner)}
      >
        <TooltipPrimitive.Popup {...stylex.props(styles.popup)}>
          {children}
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
