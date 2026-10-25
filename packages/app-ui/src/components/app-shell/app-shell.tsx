import type { StyleXProps } from "@recount/ui/base-props";
import { $color, $radius } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { $appShell } from "./app-shell.stylex.ts";

interface AppShellProps extends StyleXProps {
  /** A sidebar followed by `AppShellMain`. */
  readonly children: React.ReactNode;
}

/** Frames a page with a sidebar beside it. */
export function AppShell({ xstyle, children }: AppShellProps) {
  return <div {...stylex.props(styles.root, xstyle)}>{children}</div>;
}

interface AppShellMainProps {
  readonly children: React.ReactNode;
}

export function AppShellMain({ children }: AppShellMainProps) {
  return <main {...stylex.props(styles.main)}>{children}</main>;
}

const styles = stylex.create({
  root: {
    flex: 1,
    display: "flex",
    position: "relative",
    minHeight: 0,
  },
  main: {
    margin: $appShell.margin,
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: "0.5px",
    flex: 1,
    display: "flex",
    flexDirection: "column",
  },
});
