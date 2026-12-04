import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import { focusStyles } from "../mixins.stylex.ts";
import {
  $color,
  $duration,
  $easing,
  $radius,
  $spacing,
} from "../tokens.stylex.ts";
import { Icons } from "./icons.tsx";

export { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";

const styles = stylex.create({
  root: {
    borderColor: {
      "[data-checked]": $color.foreground,
      default: $color.borderStrong,
    },
    borderRadius: $radius.sm,
    borderStyle: "solid",
    borderWidth: 1,
    alignItems: "center",
    backgroundColor: {
      "[data-checked]": $color.foreground,
      default: $color.background,
    },
    color: $color.background,
    cursor: {
      "[data-disabled]": "not-allowed",
      "[data-readonly]": "default",
      default: "pointer",
    },
    display: "inline-flex",
    flexShrink: 0,
    justifyContent: "center",
    opacity: {
      "[data-disabled]": 0.5,
      default: 1,
    },
    transitionDuration: $duration.fast,
    transitionProperty: "background-color, border-color",
    transitionTimingFunction: $easing.standard,
    userSelect: "none",
    height: $spacing[4],
    width: $spacing[4],
  },
  indicator: {
    display: {
      "[data-unchecked]": "none",
      default: "flex",
    },
  },
});

export interface CheckboxProps
  extends
    BaseProps<Omit<CheckboxPrimitive.Root.Props, "children">>,
    StyleXProps {}

export function Checkbox({ xstyle, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      {...props}
      {...stylex.props(styles.root, focusStyles.ring, xstyle)}
    >
      <CheckboxPrimitive.Indicator {...stylex.props(styles.indicator)}>
        <Icons.Check size={12} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
