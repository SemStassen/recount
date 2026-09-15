import { Field as FieldPrimitive } from "@base-ui/react/field";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";

import { colorVars, fontSizeVars } from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {},
  label: {
    color: colorVars.foreground,
    fontSize: fontSizeVars.sm,
  },
  description: {
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.xs,
  },
  error: {
    color: colorVars.destructive,
  },
});

export type FieldProps = FieldPrimitive.Root.Props;

export function Field(props: FieldProps) {
  return <FieldPrimitive.Root {...props} {...stylex.props(styles.root)} />;
}

export type FieldLabelProps = FieldPrimitive.Label.Props & {
  xstyle?: StyleXStyles;
};

export function FieldLabel({ xstyle, ...props }: FieldLabelProps) {
  return (
    <FieldPrimitive.Label {...props} {...stylex.props(styles.label, xstyle)} />
  );
}

export const FieldControl = FieldPrimitive.Control;

export type FieldDescriptionProps = FieldPrimitive.Description.Props;

export function FieldDescription(props: FieldDescriptionProps) {
  return (
    <FieldPrimitive.Description
      {...props}
      {...stylex.props(styles.description)}
    />
  );
}

export const FieldItem = FieldPrimitive.Item;

export type FieldErrorProps = FieldPrimitive.Error.Props;

export function FieldError(props: FieldErrorProps) {
  return <FieldPrimitive.Error {...props} {...stylex.props(styles.error)} />;
}

export const FieldValidity = FieldPrimitive.Validity;

export { Field as FieldPrimitive } from "@base-ui/react/field";
