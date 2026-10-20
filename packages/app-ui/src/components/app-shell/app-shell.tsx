import { useAtomValue } from "@effect/atom-react";
import { motionTransitions } from "@recount/ui/motion";
import { $color, $controlHeight, $radius } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { AnimatePresence, motion } from "motion/react";
import { createContext, use, useMemo } from "react";

import { $appShell } from "./app-shell.stylex.ts";
import { sidebarOpenAtom } from "./sidebar-state.ts";
import { SidebarToggle } from "./sidebar-toggle.tsx";

interface AppShellState {
  /** Whether the shell shows the pinned toggle that collapses its sidebar. */
  readonly isCollapsible: boolean;
  readonly isSidebarOpen: boolean;
}

const AppShellContext = createContext<AppShellState>({
  isCollapsible: false,
  isSidebarOpen: true,
});

export function useAppShell() {
  return use(AppShellContext);
}

interface AppShellProps {
  readonly sidebar: React.ReactNode;
  readonly isCollapsible: boolean;
  readonly children: React.ReactNode;
}

/** Frames a page with a sidebar, optionally collapsible from a pinned toggle. */
export function AppShell({ sidebar, isCollapsible, children }: AppShellProps) {
  const isSidebarOpenPreference = useAtomValue(sidebarOpenAtom);
  const isSidebarOpen = !isCollapsible || isSidebarOpenPreference;

  const state = useMemo(
    () => ({ isCollapsible, isSidebarOpen }),
    [isCollapsible, isSidebarOpen]
  );

  return (
    <AppShellContext value={state}>
      <div {...stylex.props(styles.root)}>
        {isCollapsible && (
          <div {...stylex.props(styles.toggle)}>
            <SidebarToggle />
          </div>
        )}
        <AnimatePresence initial={false}>
          {isSidebarOpen && (
            <motion.div
              key="sidebar"
              initial={{ width: 0 }}
              animate={{ width: $appShell.sidebarWidth }}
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
    </AppShellContext>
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
  toggle: {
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
