import type { BaseProps } from "@recount/ui/base-props";
import * as stylex from "@stylexjs/stylex";

const styles = stylex.create({
  root: {
    alignItems: "center",
    display: "flex",
    flexGrow: 1,
    justifyContent: "center",
    height: "100%",
    width: "100%",
  },
});

export function RouteFallback(props: BaseProps<React.ComponentProps<"div">>) {
  return <div {...props} {...stylex.props(styles.root)} />;
}
