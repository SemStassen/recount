import * as stylex from "@stylexjs/stylex";

import type { StyleXProps } from "#/base-props.ts";

import {
  colorVars,
  fontSizeVars,
  radiusVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    padding: spacingVars[2],
    borderColor: colorVars.input,
    borderRadius: radiusVars.md,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: colorVars.background,
    color: colorVars.foreground,
    fontFamily: "inherit",
    fontSize: fontSizeVars.sm,
    lineHeight: 1.5,
    outlineColor: {
      default: "transparent",
      ":focus-visible": colorVars.ring,
    },
    outlineOffset: -1,
    outlineStyle: "solid",
    outlineWidth: 2,
    resize: "vertical",
    minHeight: 88,
    width: "100%",
    "::placeholder": {
      color: colorVars.mutedForeground,
    },
  },
});

export type TextareaProps = StyleXProps<React.ComponentProps<"textarea">>;

export function Textarea({ xstyle, ...props }: TextareaProps) {
  return <textarea {...props} {...stylex.props(styles.root, xstyle)} />;
}
