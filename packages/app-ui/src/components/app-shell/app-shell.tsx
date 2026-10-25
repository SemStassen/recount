import type { StyleXProps } from "@recount/ui/base-props";
import {
  $breakpoint,
  $color,
  $controlHeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { $appPage } from "../app-page.stylex.ts";
import { $appShell } from "./app-shell.stylex.ts";

interface AppShellProps extends StyleXProps {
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
  // On mobile every sidebar is a sheet, so its toggle sits over the page header.
  root: {
    [$appPage.headerInsetStart]: {
      default: "0px",
      [$breakpoint.mobile]: `calc(${$controlHeight.sm} + ${$spacing[3]})`,
    },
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
