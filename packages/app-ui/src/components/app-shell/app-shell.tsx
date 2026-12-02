import { useAtom } from "@effect/atom-react";
import { Drawer, DrawerContent } from "@recount/ui/drawer";
import { motionTransitions } from "@recount/ui/motion";
import {
  $breakpoint,
  $color,
  $controlHeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useRouter } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";

import { ActionIconButton } from "#action/action-icon-button.tsx";
import { useOnScreenSectionAction } from "#action/on-screen-actions.ts";
import { isNavigationSheetOpenAtom } from "#atoms/navigation-sidebar.ts";

import { $appPage, $appPageHeader } from "../app-page.stylex.ts";
import { $appShell } from "./app-shell.stylex.ts";
import {
  closeNavigationSidebarAction,
  openNavigationSidebarAction,
} from "./navigation-sidebar-actions.ts";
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

interface NavigationSidebarToggleProps {
  readonly isOpen: boolean;
}

function NavigationSidebarToggle({ isOpen }: NavigationSidebarToggleProps) {
  const action = isOpen
    ? closeNavigationSidebarAction
    : openNavigationSidebarAction;

  useOnScreenSectionAction("navigation", action);

  return (
    <div {...stylex.props(styles.toggle)}>
      <ActionIconButton
        action={action}
        subject={undefined}
        variant="ghost"
        aria-expanded={isOpen}
        tooltip={{ side: "bottom" }}
      />
    </div>
  );
}

interface SidebarSheetProps {
  readonly children: React.ReactNode;
}

function SidebarSheet({ children }: SidebarSheetProps) {
  const [isOpen, setIsOpen] = useAtom(isNavigationSheetOpenAtom);
  const router = useRouter();

  useEffect(
    () => () => {
      setIsOpen(false);
    },
    [setIsOpen]
  );

  useEffect(
    () =>
      router.subscribe("onResolved", () => {
        setIsOpen(false);
      }),
    [router, setIsOpen]
  );

  return (
    <Drawer open={isOpen} onOpenChange={setIsOpen}>
      <NavigationSidebarToggle isOpen={isOpen} />
      <DrawerContent aria-label="Sidebar">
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
}

function DesktopCollapsibleSidebar({
  isOpen,
  children,
}: DesktopCollapsibleSidebarProps) {
  return (
    <>
      <NavigationSidebarToggle isOpen={isOpen} />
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
}

export function CollapsibleSidebar(props: CollapsibleSidebarProps) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <SidebarSheet>{props.children}</SidebarSheet>;
  }

  return <DesktopCollapsibleSidebar {...props} />;
}
