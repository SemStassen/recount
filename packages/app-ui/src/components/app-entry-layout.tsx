import { useRender } from "@base-ui/react/use-render";
import type { BaseProps, StyleXProps } from "@recount/ui/base-props";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

const styles = stylex.create({
  root: {
    paddingBlock: $spacing[12],
    display: "flex",
    justifyContent: "center",
    height: "100%",
    width: "100%",
  },
  content: {
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    marginTop: "max(0px, 50svh - 240px)",
  },
});

type AppEntryLayoutContentProps = BaseProps<React.ComponentProps<"div">> &
  StyleXProps;

export function AppEntryLayoutContent({
  xstyle,
  ...props
}: AppEntryLayoutContentProps) {
  return <div {...props} {...stylex.props(styles.content, xstyle)} />;
}

type AppEntryLayoutProps = BaseProps<useRender.ComponentProps<"div">> &
  StyleXProps;

export function AppEntryLayout({
  render,
  ref,
  xstyle,
  ...props
}: AppEntryLayoutProps) {
  return useRender({
    defaultTagName: "div",
    render,
    ref,
    props: { ...props, ...stylex.props(styles.root, xstyle) },
  });
}
