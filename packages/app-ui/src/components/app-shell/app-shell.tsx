import { useAtomValue } from "@effect/atom-react";
import { motionStyles } from "@recount/ui/mixins.stylex";
import { $color, $controlHeight, $radius } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { $appShell } from "./app-shell.stylex.ts";
import { sidebarOpenAtom } from "./sidebar-state.ts";
import { SidebarToggle } from "./sidebar-toggle.tsx";

interface AppShellProps {
  readonly sidebar: React.ReactNode;
  readonly children: React.ReactNode;
}

/** Frames a page with a collapsible sidebar and a toggle pinned in the corner. */
export function AppShell({ sidebar, children }: AppShellProps) {
  const isSidebarOpen = useAtomValue(sidebarOpenAtom);

  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.toggle)}>
        <SidebarToggle />
      </div>
      <div
        inert={!isSidebarOpen}
        {...stylex.props(
          styles.sidebar,
          !isSidebarOpen && styles.sidebarCollapsed,
          motionStyles.reducedMotion
        )}
      >
        {sidebar}
      </div>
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
  toggle: {
    position: "absolute",
    left: `calc(${$appShell.margin} + ${$appShell.headerPaddingInline})`,
    top: `calc(${$appShell.margin} + (${$appShell.headerHeight} - ${$controlHeight.sm}) / 2)`,
  },
  sidebar: {
    overflow: "hidden",
    display: "flex",
    flexShrink: 0,
    transitionDuration: "300ms",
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
