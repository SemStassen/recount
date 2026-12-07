import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#base-props.ts";

import { focusStyles } from "../mixins.stylex.ts";
import { $color } from "../tokens.stylex.ts";
import {
  InputPrimitive,
  inputSizeStyles,
  inputStyles,
  inputVariantStyles,
} from "./input.tsx";

const styles = stylex.create({
  root: {
    alignItems: "center",
    display: "flex",
  },
  input: {
    borderWidth: 0,
    backgroundColor: "transparent",
    color: "inherit",
    flexGrow: 1,
    fontFamily: "inherit",
    fontSize: "inherit",
    fontWeight: "inherit",
    outlineStyle: "none",
    minWidth: 0,
  },
  addon: {
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
    whiteSpace: "nowrap",
  },
  text: {
    color: $color.mutedForeground,
  },
});

const addonAlignStyles = stylex.create({
  inlineStart: {
    order: -9999,
  },
  inlineEnd: {
    order: 9999,
  },
});

export interface InputGroupProps extends BaseProps<
  React.ComponentProps<"div">
> {
  size?: keyof typeof inputSizeStyles;
  variant?: keyof typeof inputVariantStyles;
}

export function InputGroup({
  size = "md",
  variant = "default",
  ...props
}: InputGroupProps) {
  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A group of an input and its addons has no native element; fieldset is for form sections.
      role="group"
      {...props}
      {...stylex.props(
        styles.root,
        inputStyles.base,
        inputVariantStyles[variant],
        variant !== "ghost" && focusStyles.withinRing,
        inputSizeStyles[size]
      )}
    />
  );
}

interface InputGroupAddonProps extends BaseProps<React.ComponentProps<"div">> {
  align?: keyof typeof addonAlignStyles;
}

export function InputGroupAddon({
  align = "inlineStart",
  ...props
}: InputGroupAddonProps) {
  return (
    /* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions jsx-a11y/click-events-have-key-events -- A click on the addon only focuses the input, which keyboard users reach directly. */
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A group of an input and its addons has no native element; fieldset is for form sections.
      role="group"
      onClick={(e) => {
        if (e.target instanceof Element && e.target.closest("button")) {
          return;
        }

        e.currentTarget.parentElement?.querySelector("input")?.focus();
      }}
      {...props}
      {...stylex.props(styles.addon, addonAlignStyles[align])}
    />
  );
}

type InputGroupTextProps = BaseProps<React.ComponentProps<"span">>;

export function InputGroupText(props: InputGroupTextProps) {
  return <span {...props} {...stylex.props(styles.text)} />;
}

type InputGroupInputProps = BaseProps<
  Omit<React.ComponentProps<"input">, "children">
>;

export function InputGroupInput(props: InputGroupInputProps) {
  return (
    <InputPrimitive
      {...props}
      {...stylex.props(inputStyles.content, styles.input)}
    />
  );
}
