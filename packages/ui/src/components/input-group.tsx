/* oxlint-disable jsx-a11y/prefer-tag-over-role */
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#/base-props.ts";

import { colorVars, spacingVars } from "../tokens.stylex.ts";
import { InputPrimitive, inputSizeStyles, inputStyles } from "./input.tsx";

const styles = stylex.create({
  root: {
    alignItems: "center",
    display: "flex",
    flexDirection: "row",
  },
  focusRing: {
    outlineColor: {
      default: "transparent",
      ":focus-within": colorVars.ring,
    },
    outlineStyle: "solid",
    outlineWidth: {
      default: 0,
      ":focus-within": 1,
    },
  },
  input: {
    borderWidth: 0,
    paddingInline: spacingVars[1],
    outlineColor: "transparent",
    outlineStyle: "solid",
    outlineWidth: 0,
  },
  addon: {
    paddingInline: spacingVars[2],
    alignItems: "center",
    display: "flex",
  },
  text: {
    color: colorVars.mutedForeground,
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
  children?: React.ReactNode;
  size?: keyof typeof inputSizeStyles;
}

export function InputGroup({ size = "md", ...props }: InputGroupProps) {
  return (
    <div
      role="group"
      {...props}
      {...stylex.props(
        styles.root,
        inputStyles.base,
        styles.focusRing,
        inputSizeStyles[size]
      )}
    />
  );
}

interface InputGroupAddonProps extends BaseProps<React.ComponentProps<"div">> {
  children?: React.ReactNode;
  align?: keyof typeof addonAlignStyles;
}

export function InputGroupAddon({
  align = "inlineStart",
  ...props
}: InputGroupAddonProps) {
  return (
    /* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions jsx-a11y/click-events-have-key-events */
    <div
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

interface InputGroupTextProps extends BaseProps<React.ComponentProps<"span">> {
  children?: React.ReactNode;
}

export function InputGroupText(props: InputGroupTextProps) {
  return <span {...props} {...stylex.props(styles.text)} />;
}

export function InputGroupInput(
  props: BaseProps<React.ComponentProps<"input">>
) {
  return (
    <InputPrimitive
      {...props}
      {...stylex.props(inputStyles.base, inputStyles.content, styles.input)}
    />
  );
}
