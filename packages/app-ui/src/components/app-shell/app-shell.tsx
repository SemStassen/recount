import type { StyleXProps } from "@recount/ui/base-props";
import { motionTransitions } from "@recount/ui/motion";
import { $color, $controlHeight, $radius } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { AnimatePresence, motion } from "motion/react";

import { $appShell } from "./app-shell.stylex.ts";

interface AppShellProps extends StyleXProps {
  readonly sidebar: React.ReactNode;
  /** Animates the sidebar in and out. Defaults to open. */
  readonly isSidebarOpen?: boolean;
  /** Pinned in the top-left corner, where it stays put whether the sidebar is open or not. */
  readonly sidebarToggle?: React.ReactNode;
  readonly children: React.ReactNode;
}

/** Frames a page with a sidebar beside it. */
export function AppShell({
  sidebar,
  isSidebarOpen = true,
  sidebarToggle,
  xstyle,
  children,
}: AppShellProps) {
  return (
    <div {...stylex.props(styles.root, xstyle)}>
      {sidebarToggle != null && (
        <div {...stylex.props(styles.sidebarToggle)}>{sidebarToggle}</div>
      )}
      <AnimatePresence initial={false}>
        {isSidebarOpen && (
          <motion.div
            key="sidebar"
            initial={{ width: 0 }}
            animate={{ width: "auto" }}
            exit={{ width: 0 }}
            transition={motionTransitions.standard}
            {...stylex.props(styles.sidebar)}
          >
            {sidebar}
          </motion.div>
        )}
      </AnimatePresence>
      <main {...stylex.props(styles.main)}>{children}</main>
    </div>
  );
}

const styles = stylex.create({
  root: {
    flex: 1,
    display: "flex",
    position: "relative",
    minHeight: 0,
  },
  // Pinned where the page header's content starts when the sidebar is closed,
  // vertically centered in the header.
  sidebarToggle: {
    position: "absolute",
    left: `calc(${$appShell.margin} + ${$appShell.headerPaddingInline})`,
    top: `calc(${$appShell.margin} + (${$appShell.headerHeight} - ${$controlHeight.sm}) / 2)`,
  },
  sidebar: {
    overflow: "hidden",
    display: "flex",
    flexShrink: 0,
  },
  main: {
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: "0.5px",
    flex: 1,
    display: "flex",
    flexDirection: "column",
    marginBottom: $appShell.margin,
    marginLeft: $appShell.margin,
    marginRight: $appShell.margin,
    marginTop: $appShell.margin,
  },
});
