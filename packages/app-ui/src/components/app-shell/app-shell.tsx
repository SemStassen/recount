import type { StyleXProps } from "@recount/ui/base-props";
import { Drawer, DrawerContent } from "@recount/ui/drawer";
import { motionTransitions } from "@recount/ui/motion";
import { $color, $controlHeight, $radius } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { AnimatePresence, motion } from "motion/react";

import { useIsMobile } from "#hooks/use-media-query.ts";

import { $appPageHeader } from "../app-page.stylex.ts";
import { $appShell } from "./app-shell.stylex.ts";
import { CloseSidebarSheetContext } from "./sidebar.tsx";

interface CollapsibleSidebar {
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
  /** Pinned in the top-left corner, where it stays put whether the sidebar is open or not. */
  readonly toggle: React.ReactNode;
}

interface AppShellProps extends StyleXProps {
  readonly sidebar: React.ReactNode;
  /** Leave out for a sidebar that is always open. On mobile, a collapsible sidebar opens as a sheet over the page. */
  readonly collapsible?: CollapsibleSidebar;
  readonly children: React.ReactNode;
}

/** Frames a page with a sidebar beside it. */
export function AppShell({
  sidebar,
  collapsible,
  xstyle,
  children,
}: AppShellProps) {
  const isMobile = useIsMobile();

  const toggle = collapsible != null && (
    <div {...stylex.props(styles.sidebarToggle)}>{collapsible.toggle}</div>
  );

  return (
    <div {...stylex.props(styles.root, xstyle)}>
      {toggle}
      {isMobile && collapsible != null ? (
        <Drawer
          open={collapsible.isOpen}
          onOpenChange={(isOpen) => {
            collapsible.onOpenChange(isOpen);
          }}
        >
          <DrawerContent aria-label="Sidebar">
            <CloseSidebarSheetContext
              value={() => {
                collapsible.onOpenChange(false);
              }}
            >
              <div {...stylex.props(styles.sheetSidebar)}>
                {toggle}
                {sidebar}
              </div>
            </CloseSidebarSheetContext>
          </DrawerContent>
        </Drawer>
      ) : (
        <AnimatePresence initial={false}>
          {(collapsible?.isOpen ?? true) && (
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
      )}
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
    insetBlockStart: `calc(${$appShell.margin} + (${$appPageHeader.height} - ${$controlHeight.sm}) / 2)`,
    insetInlineStart: `calc(${$appShell.margin} + ${$appPageHeader.paddingInline})`,
    position: "absolute",
  },
  // The sidebar keeps no gap on its right, where the page's margin provides one.
  sheetSidebar: {
    display: "flex",
    paddingInlineEnd: $appShell.margin,
  },
  sidebar: {
    overflow: "hidden",
    display: "flex",
    flexShrink: 0,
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
