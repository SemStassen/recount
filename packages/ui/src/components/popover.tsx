import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import {
  boxShadowVars,
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
  zIndexVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  positioner: {
    zIndex: zIndexVars.popover,
  },
  popup: {
    padding: spacingVars[2.5],
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.md,
    color: colorVars.popoverForeground,
    display: "flex",
    flexDirection: "column",
    minWidth: 240,
  },
  header: {
    gap: spacingVars[1],
    display: "flex",
    flexDirection: "column",
  },
  title: {
    margin: 0,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.semibold,
  },
  description: {
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
  },
});

export type PopoverProps = BaseProps<PopoverPrimitive.Root.Props>;

export function Popover(props: PopoverProps) {
  return <PopoverPrimitive.Root {...props} />;
}

export type PopoverTriggerProps = BaseProps<PopoverPrimitive.Trigger.Props>;

export function PopoverTrigger(props: PopoverTriggerProps) {
  return <PopoverPrimitive.Trigger {...props} />;
}

export interface PopoverContentProps extends StyleXProps {
  children?: React.ReactNode;
  align?: PopoverPrimitive.Positioner.Props["align"];
  alignOffset?: PopoverPrimitive.Positioner.Props["alignOffset"];
  side?: PopoverPrimitive.Positioner.Props["side"];
  sideOffset?: PopoverPrimitive.Positioner.Props["sideOffset"];
}

export function PopoverContent({
  children,
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  xstyle,
}: PopoverContentProps) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        {...stylex.props(styles.positioner)}
      >
        <PopoverPrimitive.Popup {...stylex.props(styles.popup, xstyle)}>
          {children}
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

export type PopoverHeaderProps = BaseProps<React.ComponentProps<"div">>;

export function PopoverHeader(props: PopoverHeaderProps) {
  return <div {...props} {...stylex.props(styles.header)} />;
}

export type PopoverTitleProps = BaseProps<PopoverPrimitive.Title.Props>;

export function PopoverTitle(props: PopoverTitleProps) {
  return <PopoverPrimitive.Title {...props} {...stylex.props(styles.title)} />;
}

export type PopoverDescriptionProps =
  BaseProps<PopoverPrimitive.Description.Props>;

export function PopoverDescription(props: PopoverDescriptionProps) {
  return (
    <PopoverPrimitive.Description
      {...props}
      {...stylex.props(styles.description)}
    />
  );
}

export { Popover as PopoverPrimitive } from "@base-ui/react/popover";
