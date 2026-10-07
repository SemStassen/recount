import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#base-props.ts";

import { $color, $fontSize, $fontWeight, $spacing } from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    paddingBlock: $spacing[10],
    paddingInline: $spacing[6],
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    textAlign: "center",
  },
  header: {
    gap: $spacing[1],
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
  },
  media: {
    color: $color.mutedForeground,
    display: "flex",
    marginBottom: $spacing[3],
  },
  title: {
    margin: 0,
    color: $color.foreground,
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.semibold,
    lineHeight: 1.4,
  },
  description: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
    lineHeight: 1.5,
    maxWidth: 360,
  },
  content: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    marginTop: $spacing[4],
  },
});

export function Empty(props: BaseProps<React.ComponentProps<"div">>) {
  return <div {...props} {...stylex.props(styles.root)} />;
}

export function EmptyHeader(props: BaseProps<React.ComponentProps<"div">>) {
  return <div {...props} {...stylex.props(styles.header)} />;
}

export function EmptyMedia(props: BaseProps<React.ComponentProps<"div">>) {
  return <div {...props} {...stylex.props(styles.media)} />;
}

export function EmptyTitle(props: BaseProps<React.ComponentProps<"h3">>) {
  const { children, ...rest } = props;

  return (
    <h3 {...rest} {...stylex.props(styles.title)}>
      {children}
    </h3>
  );
}

export function EmptyDescription(props: BaseProps<React.ComponentProps<"p">>) {
  return <p {...props} {...stylex.props(styles.description)} />;
}

export function EmptyContent(props: BaseProps<React.ComponentProps<"div">>) {
  return <div {...props} {...stylex.props(styles.content)} />;
}
