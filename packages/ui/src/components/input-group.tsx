/* oxlint-disable jsx-a11y/prefer-tag-over-role */
import * as stylex from "@stylexjs/stylex";

import { colorVars } from "../tokens.stylex.ts";
import { InputPrimitive, inputSizeStyles, inputStyles } from "./input.tsx";

const styles = stylex.create({
  root: {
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
    outlineColor: "transparent",
    outlineStyle: "solid",
    outlineWidth: 0,
  },
  addon: {
    display: "flex",
    alignItems: "center",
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

export interface InputGroupProps extends React.ComponentProps<"div"> {
  size?: keyof typeof inputSizeStyles;
  xstyle?: stylex.StyleXStyles;
}

export function InputGroup({ size = "md", xstyle, ...props }: InputGroupProps) {
  return (
    <div
      role="group"
      {...props}
      {...stylex.props(
        styles.root,
        inputStyles.base,
        styles.focusRing,
        inputSizeStyles[size],
        xstyle
      )}
    />
  );
}

interface InputGroupAddonProps extends React.ComponentProps<"div"> {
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

export function InputGroupText({ ...props }: React.ComponentProps<"span">) {
  return <span {...props} {...stylex.props(styles.text)} />;
}

export function InputGroupInput(props: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      {...props}
      {...stylex.props(inputStyles.base, inputStyles.content, styles.input)}
    />
  );
}
