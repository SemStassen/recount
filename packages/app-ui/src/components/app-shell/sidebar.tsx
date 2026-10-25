import type { StyleXProps } from "@recount/ui/base-props";
import { Button } from "@recount/ui/button";
import { Drawer, DrawerContent } from "@recount/ui/drawer";
import { Icons } from "@recount/ui/icons";
import { motionTransitions } from "@recount/ui/motion";
import {
  $color,
  $controlHeight,
  $fontSize,
  $spacing,
} from "@recount/ui/tokens.stylex";
import { Tooltip, TooltipContent, TooltipTrigger } from "@recount/ui/tooltip";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { useIsMobile } from "#hooks/use-media-query.ts";

import { $appPageHeader } from "../app-page.stylex.ts";
import { $appShell } from "./app-shell.stylex.ts";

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
      <SidebarToggle isOpen={isOpen} onOpenChange={onOpenChange} />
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
    <>
      <SidebarToggle isOpen={isOpen} onOpenChange={setIsOpen} />
      <Drawer open={isOpen} onOpenChange={setIsOpen}>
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
    </>
  );
}

interface SidebarToggleProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
}

function SidebarToggle({ isOpen, onOpenChange }: SidebarToggleProps) {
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
              onClick={() => {
                onOpenChange(!isOpen);
              }}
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

export function Sidebar({ children }: SidebarSlotProps) {
  return <aside {...stylex.props(styles.root)}>{children}</aside>;
}

interface SidebarHeaderProps extends SidebarSlotProps, StyleXProps {}

/** Matches the page header's height. */
export function SidebarHeader({ xstyle, children }: SidebarHeaderProps) {
  return <div {...stylex.props(styles.header, xstyle)}>{children}</div>;
}

export function SidebarContent({ children }: SidebarSlotProps) {
  return <nav {...stylex.props(styles.content)}>{children}</nav>;
}

export function SidebarFooter({ children }: SidebarSlotProps) {
  return <div {...stylex.props(styles.footer)}>{children}</div>;
}

interface SidebarGroupProps extends SidebarSlotProps {
  readonly label: string;
}

export function SidebarGroup({ label, children }: SidebarGroupProps) {
  return (
    <div>
      <div {...stylex.props(styles.groupLabel)}>{label}</div>
      <ul>{children}</ul>
    </div>
  );
}

type SidebarLinkProps = LinkProps & {
  readonly label: string;
};

export function SidebarLink({ label, ...linkProps }: SidebarLinkProps) {
  return (
    <li>
      <Button
        nativeButton={false}
        variant="ghost"
        xstyle={styles.link}
        render={<Link {...linkProps}>{label}</Link>}
      />
    </li>
  );
}

const styles = stylex.create({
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
  // The page's left margin provides the gap on the right.
  root: {
    gap: $spacing[3],
    paddingBlock: $appShell.margin,
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    paddingInlineStart: $appShell.margin,
    width: 244,
  },
  header: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    minHeight: $appPageHeader.height,
  },
  content: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
  },
  footer: {
    display: "flex",
  },
  groupLabel: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  link: {
    justifyContent: "start",
    width: "100%",
  },
});
