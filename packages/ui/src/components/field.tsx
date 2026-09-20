import { Field as FieldPrimitive } from "@base-ui/react/field";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#/base-props.ts";

import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    gap: spacingVars[1.5],
    display: "flex",
    flexDirection: "column",
  },
  label: {
    color: colorVars.foreground,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
  },
  description: {
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.xs,
  },
  error: {
    color: colorVars.destructive,
  },
});

export interface FieldProps extends BaseProps<FieldPrimitive.Root.Props> {
  children?: React.ReactNode;
}

export function Field(props: FieldProps) {
  return <FieldPrimitive.Root {...props} {...stylex.props(styles.root)} />;
}

export interface FieldLabelProps extends StyleXProps<FieldPrimitive.Label.Props> {
  children?: React.ReactNode;
}

export function FieldLabel({ xstyle, ...props }: FieldLabelProps) {
  return (
    <FieldPrimitive.Label {...props} {...stylex.props(styles.label, xstyle)} />
  );
}

interface FieldControlProps extends BaseProps<FieldPrimitive.Control.Props> {
  children?: React.ReactNode;
}

export function FieldControl(props: FieldControlProps) {
  return <FieldPrimitive.Control {...props} />;
}

export interface FieldDescriptionProps extends BaseProps<FieldPrimitive.Description.Props> {
  children?: React.ReactNode;
}

export function FieldDescription(props: FieldDescriptionProps) {
  return (
    <FieldPrimitive.Description
      {...props}
      {...stylex.props(styles.description)}
    />
  );
}

interface FieldItemProps extends BaseProps<FieldPrimitive.Item.Props> {
  children?: React.ReactNode;
}

export function FieldItem(props: FieldItemProps) {
  return <FieldPrimitive.Item {...props} />;
}

export interface FieldErrorProps extends BaseProps<FieldPrimitive.Error.Props> {
  children?: React.ReactNode;
}

export function FieldError(props: FieldErrorProps) {
  return <FieldPrimitive.Error {...props} {...stylex.props(styles.error)} />;
}

interface FieldValidityProps extends BaseProps<FieldPrimitive.Validity.Props> {
  children: FieldPrimitive.Validity.Props["children"];
}

export function FieldValidity(props: FieldValidityProps) {
  return <FieldPrimitive.Validity {...props} />;
}

export { Field as FieldPrimitive } from "@base-ui/react/field";
