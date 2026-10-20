import { useAtomValue } from "@effect/atom-react";
import { $color, $controlHeight, $radius } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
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
        <div
          inert={!isSidebarOpen}
          {...stylex.props(
            styles.sidebar,
            !isSidebarOpen && styles.sidebarCollapsed
          )}
        >
          {sidebar}
        </div>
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
    transitionDuration: {
      default: "300ms",
      "@media (prefers-reduced-motion: reduce)": "0s",
    },
    transitionProperty: "width",
    transitionTimingFunction: "cubic-bezier(0.2, 0, 0, 1)",
    width: $appShell.sidebarWidth,
  },
  // Collapsed, the sidebar leaves the same gutter as the page's other margins.
  sidebarCollapsed: {
    width: $appShell.margin,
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
    marginRight: $appShell.margin,
    marginTop: $appShell.margin,
  },
});
