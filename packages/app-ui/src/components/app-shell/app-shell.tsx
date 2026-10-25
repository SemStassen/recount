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

interface AppShellProps {
  /** Whether the sidebar sits beside the page on desktop; otherwise its toggle sits over the page header. */
  readonly isSidebarBeside: boolean;
  readonly children: React.ReactNode;
}

/** Frames a page with a sidebar beside it. */
export function AppShell({ isSidebarBeside, children }: AppShellProps) {
  return (
    <div
      {...stylex.props(
        styles.root,
        isSidebarBeside
          ? styles.toggleOverHeaderOnMobile
          : styles.toggleOverHeader
      )}
    >
      {children}
    </div>
  );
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
  toggleOverHeader: {
    [$appPage.headerInsetStart]: `calc(${$controlHeight.sm} + ${$spacing[3]})`,
  },
  // On mobile every sidebar is a sheet, so its toggle sits over the page header.
  toggleOverHeaderOnMobile: {
    [$appPage.headerInsetStart]: {
      default: "0px",
      [$breakpoint.mobile]: `calc(${$controlHeight.sm} + ${$spacing[3]})`,
    },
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
