import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import { motionStyles } from "../styles.stylex.ts";
import { $boxShadow, $color, $radius, $spacing } from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    margin: 0,
    padding: 0,
    borderColor: {
      "[data-checked]": $color.foreground,
      default: $color.borderStrong,
    },
    borderRadius: $radius.full,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: {
      "[data-checked]": $color.foreground,
      default: $color.input,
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
      ":focus-visible": $color.ring,
    },
    outlineOffset: 2,
    outlineStyle: "solid",
    outlineWidth: 2,
    position: "relative",
    transitionDuration: "120ms",
    transitionProperty: "background-color, border-color",
    userSelect: "none",
    verticalAlign: "middle",
    height: $spacing[6],
    width: $spacing[10],
  },
  thumb: {
    borderRadius: $radius.full,
    backgroundColor: $color.background,
    boxShadow: $boxShadow.xs,
    insetBlockStart: 3,
    insetInlineStart: {
      "[data-checked]": "calc(100% - 19px)",
      default: 3,
    },
    pointerEvents: "none",
    position: "absolute",
    transitionDuration: "120ms",
    transitionProperty: "inset-inline-start",
    height: $spacing[4],
    width: $spacing[4],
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
