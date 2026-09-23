import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#/base-props.ts";

import { motionStyles } from "../styles.stylex.ts";
import {
  boxShadowVars,
  colorVars,
  radiusVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    margin: 0,
    padding: 0,
    borderColor: {
      "[data-checked]": colorVars.foreground,
      default: colorVars.borderStrong,
    },
    borderRadius: radiusVars.full,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: {
      "[data-checked]": colorVars.foreground,
      default: colorVars.input,
    },
    boxSizing: "border-box",
    cursor: {
      "[data-disabled]": "not-allowed",
      "[data-readonly]": "default",
      default: "pointer",
    },
    display: "inline-flex",
    flexShrink: 0,
    opacity: {
      "[data-disabled]": 0.5,
      default: 1,
    },
    outlineColor: {
      default: "transparent",
      ":focus-visible": colorVars.ring,
    },
    outlineOffset: 2,
    outlineStyle: "solid",
    outlineWidth: 2,
    position: "relative",
    transitionDuration: "120ms",
    transitionProperty: "background-color, border-color",
    userSelect: "none",
    verticalAlign: "middle",
    height: spacingVars[6],
    width: spacingVars[10],
  },
  thumb: {
    borderRadius: radiusVars.full,
    backgroundColor: colorVars.background,
    boxShadow: boxShadowVars.xs,
    insetBlockStart: 3,
    insetInlineStart: {
      "[data-checked]": "calc(100% - 19px)",
      default: 3,
    },
    pointerEvents: "none",
    position: "absolute",
    transitionDuration: "120ms",
    transitionProperty: "inset-inline-start",
    height: spacingVars[4],
    width: spacingVars[4],
  },
});

export interface SwitchProps
  extends
    BaseProps<Omit<SwitchPrimitive.Root.Props, "children">>,
    StyleXProps {}

export function Switch({ xstyle, ...props }: SwitchProps) {
  return (
    <SwitchPrimitive.Root
      {...props}
      {...stylex.props(styles.root, motionStyles.reducedMotion, xstyle)}
    >
      <SwitchPrimitive.Thumb
        {...stylex.props(styles.thumb, motionStyles.reducedMotion)}
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch as SwitchPrimitive } from "@base-ui/react/switch";
