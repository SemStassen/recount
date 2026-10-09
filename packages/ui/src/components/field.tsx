import { Field as FieldPrimitive } from "@base-ui/react/field";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import { $color, $fontSize, $fontWeight, $spacing } from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    gap: $spacing[1.5],
    display: "flex",
    flexDirection: "column",
  },
  horizontal: {
    gap: $spacing[4],
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  label: {
    color: $color.foreground,
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
  description: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
  error: {
    color: $color.destructive,
  },
});

export type FieldProps = BaseProps<FieldPrimitive.Root.Props> &
  StyleXProps & {
    layout?: "vertical" | "horizontal";
  };

export function Field({ layout = "vertical", xstyle, ...props }: FieldProps) {
  return (
    <FieldPrimitive.Root
      {...props}
      {...stylex.props(
        styles.root,
        layout === "horizontal" && styles.horizontal,
        xstyle
      )}
    />
  );
}

export type FieldLabelProps = BaseProps<FieldPrimitive.Label.Props> &
  StyleXProps;

export function FieldLabel({ xstyle, ...props }: FieldLabelProps) {
  return (
    <FieldPrimitive.Label {...props} {...stylex.props(styles.label, xstyle)} />
  );
}

type FieldControlProps = BaseProps<FieldPrimitive.Control.Props>;

export function FieldControl(props: FieldControlProps) {
  return <FieldPrimitive.Control {...props} />;
}

export type FieldDescriptionProps = BaseProps<FieldPrimitive.Description.Props>;

export function FieldDescription(props: FieldDescriptionProps) {
  return (
    <FieldPrimitive.Description
      {...props}
      {...stylex.props(styles.description)}
    />
  );
}

type FieldItemProps = BaseProps<FieldPrimitive.Item.Props>;

export function FieldItem(props: FieldItemProps) {
  return <FieldPrimitive.Item {...props} />;
}

export type FieldErrorProps = BaseProps<FieldPrimitive.Error.Props>;

export function FieldError(props: FieldErrorProps) {
  return <FieldPrimitive.Error {...props} {...stylex.props(styles.error)} />;
}

type FieldValidityProps = BaseProps<FieldPrimitive.Validity.Props>;

export function FieldValidity(props: FieldValidityProps) {
  return <FieldPrimitive.Validity {...props} />;
}

export { Field as FieldPrimitive } from "@base-ui/react/field";
