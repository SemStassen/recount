import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import {
  boxShadowVars,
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
    paddingBlock: spacingVars[1.5],
    paddingInline: spacingVars[2],
    backgroundColor: colorVars.foreground,
    boxShadow: boxShadowVars.sm,
    color: colorVars.background,
    fontSize: fontSizeVars.xs,
    lineHeight: 1.4,
    maxWidth: 240,
  },
});

export function TooltipProvider(
  props: BasePropsWithChildren<TooltipPrimitive.Provider.Props>
) {
  return <TooltipPrimitive.Provider {...props} />;
}

export function Tooltip(
  props: BasePropsWithChildren<TooltipPrimitive.Root.Props>
) {
  return <TooltipPrimitive.Root {...props} />;
}

export function TooltipTrigger(
  props: BasePropsWithChildren<TooltipPrimitive.Trigger.Props>
) {
  return <TooltipPrimitive.Trigger {...props} />;
}

export interface TooltipContentProps extends BaseProps<TooltipPrimitive.Popup.Props> {
  side?: TooltipPrimitive.Positioner.Props["side"];
  align?: TooltipPrimitive.Positioner.Props["align"];
  sideOffset?: TooltipPrimitive.Positioner.Props["sideOffset"];
}

export function TooltipContent({
  side = "top",
  align = "center",
  sideOffset = 6,
  ...props
}: TooltipContentProps) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        {...stylex.props(styles.positioner)}
      >
        <TooltipPrimitive.Popup {...props} {...stylex.props(styles.popup)} />
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
