import { Button } from "@recount/ui/button";
import { Drawer, DrawerContent, DrawerTrigger } from "@recount/ui/drawer";
import { Icons } from "@recount/ui/icons";
import { motionTransitions } from "@recount/ui/motion";
import {
  $color,
  $controlHeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import { Tooltip, TooltipContent, TooltipTrigger } from "@recount/ui/tooltip";
import * as stylex from "@stylexjs/stylex";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { useIsMobile } from "#hooks/use-media-query.ts";

import { $appPage, $appPageHeader } from "../app-page.stylex.ts";
import { $appShell, $appShellVars } from "./app-shell.stylex.ts";

interface AppShellProps {
  /** Whether the sidebar is open beside the page on desktop; otherwise its toggle sits over the page header. */
  readonly isSidebarOpen: boolean;
  readonly children: React.ReactNode;
}

/** Frames a page with a sidebar beside it. */
export function AppShell({ isSidebarOpen, children }: AppShellProps) {
  return (
    <div
      {...stylex.props(
        styles.root,
        isSidebarOpen
          ? styles.toggleOverHeaderWhileOpen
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

interface SidebarSlotProps {
  readonly children: React.ReactNode;
}

/** On mobile the sidebar opens as a sheet over the page instead. */
export function FixedSidebar({ children }: SidebarSlotProps): React.ReactNode {
  const isMobile = useIsMobile();

  return isMobile ? <SidebarSheet>{children}</SidebarSheet> : children;
}

interface CollapsibleSidebarProps extends SidebarSlotProps {
  /** Whether the sidebar sits beside the page. On mobile it opens as a sheet over the page instead. */
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
}

export function CollapsibleSidebar({
  isOpen,
  onOpenChange,
  children,
}: CollapsibleSidebarProps) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <SidebarSheet>{children}</SidebarSheet>;
  }

  return (
    <>
      <SidebarToggle
        isOpen={isOpen}
        onClick={() => {
          onOpenChange(!isOpen);
        }}
      />
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="sidebar"
            initial={{ width: 0 }}
            animate={{ width: "auto" }}
            exit={{ width: 0 }}
            transition={motionTransitions.standard}
            {...stylex.props(styles.collapsible)}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function SidebarSheet({ children }: SidebarSlotProps) {
  // The sheet covers the page, so it starts closed and isn't remembered.
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Drawer open={isOpen} onOpenChange={setIsOpen}>
      <SidebarToggle isOpen={isOpen} render={<DrawerTrigger />} />
      <DrawerContent
        aria-label="Sidebar"
        // The sheet covers the page, so following any link in it closes it.
        onClick={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("a") != null
          ) {
            setIsOpen(false);
          }
        }}
      >
        <div {...stylex.props(styles.sheet)}>{children}</div>
      </DrawerContent>
    </Drawer>
  );
}

interface SidebarToggleProps extends Pick<
  React.ComponentProps<typeof Button>,
  "onClick" | "render"
> {
  readonly isOpen: boolean;
}

function SidebarToggle({ isOpen, onClick, render }: SidebarToggleProps) {
  const label = isOpen ? "Close sidebar" : "Open sidebar";

  return (
    <div {...stylex.props(styles.toggle)}>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={label}
              onClick={onClick}
              render={render}
            >
              <Icons.PanelLeft />
            </Button>
          }
        />
        <TooltipContent side="bottom">{label}</TooltipContent>
      </Tooltip>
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
  toggleOverHeader: {
    [$appPage.headerInsetStart]: `calc(${$controlHeight.sm} + ${$spacing[3]})`,
  },
  // A var override with a media condition can't be used here: StyleX emits its
  // default unlayered and its media rule in a layer, so the default always wins.
  toggleOverHeaderWhileOpen: {
    [$appPage.headerInsetStart]: $appShellVars.openSidebarToggleRoom,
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
  // Pinned in the top-left corner, where the page header's content starts when the
  // sidebar is closed, vertically centered in the header. Positioned against the AppShell.
  toggle: {
    insetBlockStart: `calc(${$appShell.margin} + (${$appPageHeader.height} - ${$controlHeight.sm}) / 2)`,
    insetInlineStart: `calc(${$appShell.margin} + ${$appPageHeader.paddingInline})`,
    position: "absolute",
  },
  // The sidebar keeps no gap on its right, where the page's margin provides one.
  sheet: {
    display: "flex",
    paddingInlineEnd: $appShell.margin,
  },
  collapsible: {
    overflow: "hidden",
    display: "flex",
    flexShrink: 0,
  },
});
