import type { BaseProps, StyleXProps } from "@recount/ui/base-props";
import { $fontWeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ComponentProps, ReactNode } from "react";

type SettingsContentProps = BaseProps<ComponentProps<"div">> &
  StyleXProps & {
    title: ReactNode;
  };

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

const styles = stylex.create({
  content: {
    gap: $spacing[8],
    marginInline: "auto",
    paddingBlock: $spacing[6],
    display: "flex",
    flexDirection: "column",
    maxWidth: "44rem",
    width: "100%",
  },
  title: {
    margin: 0,
    fontSize: "1.5rem",
    fontWeight: $fontWeight.medium,
    lineHeight: 1.3,
  },
});
