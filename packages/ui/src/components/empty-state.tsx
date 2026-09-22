import * as stylex from "@stylexjs/stylex";

import type { BasePropsWithChildren } from "#/base-props.ts";

import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    paddingBlock: spacingVars[10],
    paddingInline: spacingVars[6],
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    textAlign: "center",
  },
  header: {
    gap: spacingVars[1],
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
  },
  media: {
    color: colorVars.mutedForeground,
    display: "flex",
    marginBottom: spacingVars[3],
  },
  title: {
    margin: 0,
    color: colorVars.foreground,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.semibold,
    lineHeight: 1.4,
  },
  description: {
    margin: 0,
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
    lineHeight: 1.5,
    maxWidth: 360,
  },
  content: {
    gap: spacingVars[2],
    alignItems: "center",
    display: "flex",
    marginTop: spacingVars[4],
  },
});

export function Empty(
  props: BasePropsWithChildren<React.ComponentProps<"div">>
) {
  return <div {...props} {...stylex.props(styles.root)} />;
}

export function EmptyHeader(
  props: BasePropsWithChildren<React.ComponentProps<"div">>
) {
  return <div {...props} {...stylex.props(styles.header)} />;
}

export function EmptyMedia(
  props: BasePropsWithChildren<React.ComponentProps<"div">>
) {
  return <div {...props} {...stylex.props(styles.media)} />;
}

export function EmptyTitle(
  props: BasePropsWithChildren<React.ComponentProps<"h3">>
) {
  const { children, ...rest } = props;

  return (
    <h3 {...rest} {...stylex.props(styles.title)}>
      {children}
    </h3>
  );
}

export function EmptyDescription(
  props: BasePropsWithChildren<React.ComponentProps<"p">>
) {
  return <p {...props} {...stylex.props(styles.description)} />;
}

export function EmptyContent(
  props: BasePropsWithChildren<React.ComponentProps<"div">>
) {
  return <div {...props} {...stylex.props(styles.content)} />;
}
