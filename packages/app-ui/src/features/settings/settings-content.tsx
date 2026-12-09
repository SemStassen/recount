import type { BaseProps, StyleXProps } from "@recount/ui/base-props";
import { $fontWeight, $spacing, $fontSize } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ComponentProps, ReactNode } from "react";

type SettingsContentProps = BaseProps<ComponentProps<"div">> &
  StyleXProps & {
    title: ReactNode;
  };

const styles = stylex.create({
  content: {
    gap: $spacing[8],
    paddingBlock: $spacing[6],
    display: "flex",
    flexDirection: "column",
    width: "100%",
  },
  title: {
    fontSize: $fontSize["2xl"],
    fontWeight: $fontWeight.medium,
    lineHeight: 1.3,
  },
});

export function SettingsContent({
  title,
  children,
  xstyle,
  ...props
}: SettingsContentProps) {
  return (
    <div {...props} {...stylex.props(styles.content, xstyle)}>
      <h1 {...stylex.props(styles.title)}>{title}</h1>
      {children}
    </div>
  );
}
