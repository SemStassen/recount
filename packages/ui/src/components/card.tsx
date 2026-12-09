import { useRender } from "@base-ui/react/use-render";
import * as stylex from "@stylexjs/stylex";
import type { ComponentProps } from "react";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "../tokens.stylex.ts";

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
  header: {
    padding: $spacing[3],
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
  },
  title: {
    flex: "1",
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
  },
  content: {
    gap: $spacing[3],
    paddingInline: $spacing[3],
    display: "flex",
    flexDirection: "column",
    paddingBlockEnd: $spacing[3],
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

export interface CardHeaderProps
  extends BaseProps<ComponentProps<"div">>, StyleXProps {}

export function CardHeader({ xstyle, ...props }: CardHeaderProps) {
  return <div {...props} {...stylex.props(styles.header, xstyle)} />;
}

export interface CardTitleProps
  extends BaseProps<useRender.ComponentProps<"h2">>, StyleXProps {}

export function CardTitle({ render, ref, xstyle, ...props }: CardTitleProps) {
  return useRender({
    defaultTagName: "h2",
    render,
    ref,
    props: {
      ...props,
      ...stylex.props(styles.title, xstyle),
    },
  });
}

export interface CardContentProps
  extends BaseProps<ComponentProps<"div">>, StyleXProps {}

export function CardContent({ xstyle, ...props }: CardContentProps) {
  return <div {...props} {...stylex.props(styles.content, xstyle)} />;
}
