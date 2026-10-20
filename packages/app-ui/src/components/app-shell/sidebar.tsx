import { Button } from "@recount/ui/button";
import {
  $color,
  $controlHeight,
  $fontSize,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";

import { $appShell } from "./app-shell.stylex.ts";

interface SidebarSlotProps {
  readonly children: React.ReactNode;
}

export function Sidebar({ children }: SidebarSlotProps) {
  return <aside {...stylex.props(styles.root)}>{children}</aside>;
}

interface SidebarHeaderProps extends SidebarSlotProps {
  /** Leaves room for a sidebar toggle pinned in the shell's corner. */
  readonly besideToggle?: boolean;
}

/** Matches the page header's height. */
export function SidebarHeader({
  besideToggle = false,
  children,
}: SidebarHeaderProps) {
  return (
    <div
      {...stylex.props(
        styles.header,
        besideToggle && styles.headerBesideToggle
      )}
    >
      {children}
    </div>
  );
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
  // The page's left margin provides the gap on the right.
  root: {
    gap: $spacing[3],
    paddingBlock: $appShell.margin,
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    paddingLeft: $appShell.margin,
    width: $appShell.sidebarWidth,
  },
  header: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    minHeight: $appShell.headerHeight,
  },
  // Starts after the pinned toggle, which the sidebar's own padding offsets.
  headerBesideToggle: {
    paddingLeft: `calc(${$appShell.headerPaddingInline} + ${$controlHeight.sm} + ${$spacing[2]})`,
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
