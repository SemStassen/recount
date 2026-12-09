import { useRender } from "@base-ui/react/use-render";
import * as stylex from "@stylexjs/stylex";
import type { ComponentProps } from "react";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import { $color, $radius, $spacing } from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    borderColor: $color.border,
    borderRadius: $radius.xl,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: $color.card,
    color: $color.cardForeground,
    display: "flex",
    flexDirection: "column",
  },
  content: {
    padding: $spacing[4],
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
  },
});

export interface CardProps
  extends BaseProps<useRender.ComponentProps<"div">>, StyleXProps {}

export function Card({ render, ref, xstyle, ...props }: CardProps) {
  return useRender({
    defaultTagName: "div",
    render,
    ref,
    props: {
      ...props,
      ...stylex.props(styles.root, xstyle),
    },
  });
}

export interface CardContentProps
  extends BaseProps<ComponentProps<"div">>, StyleXProps {}

export function CardContent({ xstyle, ...props }: CardContentProps) {
  return <div {...props} {...stylex.props(styles.content, xstyle)} />;
}
