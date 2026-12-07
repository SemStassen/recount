import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import { focusStyles } from "../mixins.stylex.ts";
import { $spacing } from "../tokens.stylex.ts";
import { inputStyles, inputVariantStyles } from "./input.tsx";

export const textareaStyles = stylex.create({
  base: {
    fieldSizing: "content",
    padding: $spacing[2],
    resize: "none",
  },
  // `field-sizing: content` ignores `rows`, so `rows` sets the minimum height.
  rows: (rows: number) => ({ minHeight: `${rows}lh` }),
});

export interface TextareaProps
  extends
    BaseProps<Omit<React.ComponentProps<"textarea">, "children">>,
    StyleXProps {
  variant?: keyof typeof inputVariantStyles;
}

export function Textarea({
  variant = "default",
  rows = 3,
  xstyle,
  ...props
}: TextareaProps) {
  return (
    <textarea
      {...props}
      rows={rows}
      {...stylex.props(
        inputStyles.base,
        inputStyles.content,
        inputVariantStyles[variant],
        textareaStyles.base,
        textareaStyles.rows(rows),
        variant !== "ghost" && focusStyles.insetRing,
        xstyle
      )}
    />
  );
}
