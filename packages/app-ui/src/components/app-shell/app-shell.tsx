import { useAtomSet } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Drawer, DrawerContent, DrawerTrigger } from "@recount/ui/drawer";
import { Icons } from "@recount/ui/icons";
import { motionTransitions } from "@recount/ui/motion";
import {
  $breakpoint,
  $color,
  $controlHeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

import { navigationSidebarAtom } from "#atoms/sidebar-controls.ts";
import type { SidebarControl } from "#atoms/sidebar-controls.ts";
import { ShortcutTooltip } from "#components/shortcut-tooltip.tsx";
import { hotkeys } from "#lib/hotkeys.ts";

import { $appPage, $appPageHeader } from "../app-page.stylex.ts";
import { $appShell } from "./app-shell.stylex.ts";
import { useIsMobile } from "./use-is-mobile.ts";

const styles = stylex.create({
  root: {
    flex: "1",
    display: "flex",
    position: "relative",
    minHeight: 0,
  },
  toggleOverHeader: {
    [$appPage.headerInsetStart]: `calc(${$controlHeight.sm} + ${$spacing[3]})`,
  },
  // The page is one layer, so nothing it positions can cover the sidebar toggle.
  main: {
    margin: { default: $appShell.margin, [$breakpoint.mobile]: "0px" },
    borderColor: $color.border,
    borderRadius: { default: $radius.lg, [$breakpoint.mobile]: "0px" },
    borderStyle: "solid",
    borderWidth: { default: "0.5px", [$breakpoint.mobile]: "0px" },
    flex: "1",
    display: "flex",
    flexDirection: "column",
    isolation: "isolate",
  },
  // A box the size of the page header's start, so the toggle lines up with header content.
  // Positioned against the AppShell, not the page.
  toggle: {
    paddingInline: $appPageHeader.paddingInline,
    alignItems: "center",
    display: "flex",
    insetBlockStart: { default: $appShell.margin, [$breakpoint.mobile]: "0px" },
    insetInlineStart: {
      default: $appShell.margin,
      [$breakpoint.mobile]: "0px",
    },
    position: "absolute",
    zIndex: 1,
    height: $appPageHeader.height,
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

interface AppShellProps {
  readonly isSidebarOpen: boolean;
  readonly children: React.ReactNode;
}

export function AppShell({ isSidebarOpen, children }: AppShellProps) {
  const isMobile = useIsMobile();

  return (
    <div
      {...stylex.props(
        styles.root,
        // On mobile every sidebar is a sheet, so its toggle always sits over the header.
        (!isSidebarOpen || isMobile) && styles.toggleOverHeader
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
      <ShortcutTooltip
        label={label}
        hotkey={hotkeys.navigationSidebar}
        side="bottom"
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          onClick={onClick}
          render={render}
        >
          <Icons.PanelLeft />
        </Button>
      </ShortcutTooltip>
    </div>
  );
}

function useRegisterNavigationSidebar(
  isOpen: boolean,
  setIsOpen: (isOpen: boolean) => void
) {
  const setNavigationSidebar = useAtomSet(navigationSidebarAtom);

  useEffect(() => {
    const control: SidebarControl = { isOpen, setIsOpen };

    setNavigationSidebar(control);

    return () => {
      setNavigationSidebar((current) => (current === control ? null : current));
    };
  }, [setNavigationSidebar, isOpen, setIsOpen]);
}

interface SidebarSheetProps {
  readonly children: React.ReactNode;
}

function SidebarSheet({ children }: SidebarSheetProps) {
  // The sheet covers the page, so it starts closed and is not remembered.
  const [isOpen, setIsOpen] = useState(false);

  useRegisterNavigationSidebar(isOpen, setIsOpen);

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

interface FixedSidebarProps {
  readonly children: React.ReactNode;
}

/** On mobile the sidebar opens as a sheet over the page instead. */
export function FixedSidebar({ children }: FixedSidebarProps): React.ReactNode {
  const isMobile = useIsMobile();

  return isMobile ? <SidebarSheet>{children}</SidebarSheet> : children;
}

interface DesktopCollapsibleSidebarProps {
  readonly children: React.ReactNode;
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
}

function DesktopCollapsibleSidebar({
  isOpen,
  onOpenChange,
  children,
}: DesktopCollapsibleSidebarProps) {
  useRegisterNavigationSidebar(isOpen, onOpenChange);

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

interface CollapsibleSidebarProps {
  readonly children: React.ReactNode;
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
}

export function CollapsibleSidebar(props: CollapsibleSidebarProps) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <SidebarSheet>{props.children}</SidebarSheet>;
  }

  return <DesktopCollapsibleSidebar {...props} />;
}
