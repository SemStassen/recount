import type { BaseProps, StyleXProps } from "@recount/ui/base-props";
import { fontWeightVars, spacingVars } from "@recount/ui/tokens.stylex";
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
    gap: spacingVars[8],
    marginInline: "auto",
    paddingBlock: spacingVars[6],
    display: "flex",
    flexDirection: "column",
    maxWidth: "44rem",
    width: "100%",
  },
  title: {
    margin: 0,
    fontSize: "1.5rem",
    fontWeight: fontWeightVars.medium,
    lineHeight: 1.3,
  },
});
