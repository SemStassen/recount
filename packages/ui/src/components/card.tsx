import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: colorVars.card,
    color: colorVars.cardForeground,
  },
  header: {
    padding: spacingVars[4],
    gap: spacingVars[1],
    display: "grid",
  },
  title: {
    margin: 0,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.semibold,
  },
  description: {
    margin: 0,
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
  },
  content: {
    paddingInline: spacingVars[4],
    paddingBottom: spacingVars[4],
  },
  footer: {
    padding: spacingVars[3],
    borderColor: colorVars.border,
    borderStyle: "solid",
    borderWidth: 0,
    gap: spacingVars[2],
    alignItems: "center",
    display: "flex",
    borderTopWidth: 1,
  },
});

type DivProps = BaseProps<React.ComponentProps<"div">> & {
  children?: React.ReactNode;
};

export function Card(props: DivProps) {
  return <div {...props} {...stylex.props(styles.root)} />;
}

export function CardHeader(props: DivProps) {
  return <div {...props} {...stylex.props(styles.header)} />;
}

export function CardTitle({
  children,
  ...props
}: BaseProps<React.ComponentProps<"h3">> & { children?: React.ReactNode }) {
  return (
    <h3 {...props} {...stylex.props(styles.title)}>
      {children}
    </h3>
  );
}

export function CardDescription(
  props: BasePropsWithChildren<React.ComponentProps<"p">>
) {
  return <p {...props} {...stylex.props(styles.description)} />;
}

export function CardContent(props: DivProps) {
  return <div {...props} {...stylex.props(styles.content)} />;
}

export function CardFooter(props: DivProps) {
  return <div {...props} {...stylex.props(styles.footer)} />;
}
