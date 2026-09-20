import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import { colorVars, radiusVars, spacingVars } from "../tokens.stylex.ts";

const styles = stylex.create({
  group: {
    gap: spacingVars[2],
    display: "grid",
  },
  root: {
    borderColor: {
      "[data-checked]": colorVars.primary,
      default: colorVars.input,
    },
    borderRadius: radiusVars.full,
    borderStyle: "solid",
    borderWidth: 1,
    alignItems: "center",
    backgroundColor: colorVars.background,
    display: "inline-flex",
    flexShrink: 0,
    justifyContent: "center",
    outlineColor: {
      default: "transparent",
      ":focus-visible": colorVars.ring,
    },
    outlineOffset: 2,
    outlineStyle: "solid",
    outlineWidth: 2,
    height: 16,
    width: 16,
  },
  indicator: {
    borderRadius: radiusVars.full,
    backgroundColor: colorVars.primary,
    height: 8,
    width: 8,
  },
});

export function RadioGroup(
  props: BasePropsWithChildren<RadioGroupPrimitive.Props>
) {
  return <RadioGroupPrimitive {...props} {...stylex.props(styles.group)} />;
}

export function Radio(props: BaseProps<RadioPrimitive.Root.Props>) {
  return (
    <RadioPrimitive.Root {...props} {...stylex.props(styles.root)}>
      <RadioPrimitive.Indicator {...stylex.props(styles.indicator)} />
    </RadioPrimitive.Root>
  );
}

export { Radio as RadioPrimitive } from "@base-ui/react/radio";
