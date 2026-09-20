import { NumberField as NumberFieldPrimitive } from "@base-ui/react/number-field";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import {
  colorVars,
  controlHeightVars,
  fontSizeVars,
  radiusVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  group: {
    borderColor: colorVars.input,
    borderRadius: radiusVars.md,
    borderStyle: "solid",
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "stretch",
    backgroundColor: colorVars.background,
    display: "inline-flex",
    height: controlHeightVars.md,
  },
  input: {
    borderWidth: 0,
    outline: "none",
    paddingInline: 8,
    backgroundColor: "transparent",
    color: colorVars.foreground,
    fontSize: fontSizeVars.sm,
    textAlign: "center",
    minWidth: 64,
  },
  stepper: {
    borderColor: colorVars.border,
    borderStyle: "solid",
    borderWidth: 0,
    alignItems: "center",
    backgroundColor: {
      default: "transparent",
      ":hover": colorVars.secondary,
    },
    color: colorVars.mutedForeground,
    display: "inline-flex",
    justifyContent: "center",
    width: 30,
  },
  decrement: {
    borderRightWidth: 1,
  },
  increment: {
    borderLeftWidth: 1,
  },
});

export function NumberField(
  props: BasePropsWithChildren<NumberFieldPrimitive.Root.Props>
) {
  return <NumberFieldPrimitive.Root {...props} />;
}

export function NumberFieldGroup(
  props: BasePropsWithChildren<NumberFieldPrimitive.Group.Props>
) {
  return (
    <NumberFieldPrimitive.Group {...props} {...stylex.props(styles.group)} />
  );
}

export function NumberFieldInput(
  props: BaseProps<NumberFieldPrimitive.Input.Props>
) {
  return (
    <NumberFieldPrimitive.Input {...props} {...stylex.props(styles.input)} />
  );
}

export function NumberFieldDecrement(
  props: BasePropsWithChildren<NumberFieldPrimitive.Decrement.Props>
) {
  return (
    <NumberFieldPrimitive.Decrement
      {...props}
      {...stylex.props(styles.stepper, styles.decrement)}
    >
      −
    </NumberFieldPrimitive.Decrement>
  );
}

export function NumberFieldIncrement(
  props: BasePropsWithChildren<NumberFieldPrimitive.Increment.Props>
) {
  return (
    <NumberFieldPrimitive.Increment
      {...props}
      {...stylex.props(styles.stepper, styles.increment)}
    >
      +
    </NumberFieldPrimitive.Increment>
  );
}

export { NumberField as NumberFieldPrimitive } from "@base-ui/react/number-field";
