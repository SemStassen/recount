import type { StyleXProps } from "@recount/ui/base-props";
import { Button } from "@recount/ui/button";
import { $color, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";

import { ShortcutTooltip } from "#components/shortcut-tooltip.tsx";
import type { TooltipPositionProps } from "#components/shortcut-tooltip.tsx";

import { $appPageHeader } from "../app-page.stylex.ts";
import { $appShell } from "./app-shell.stylex.ts";

interface SidebarProps {
  readonly children: React.ReactNode;
}

const styles = stylex.create({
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
  groupLabel: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  // The router marks the link to the current page with aria-current.
  link: {
    backgroundColor: {
      "[aria-current='page']": $color.muted,
      default: "transparent",
      ":hover": $color.muted,
    },
    color: {
      "[aria-current='page']": $color.foreground,
      default: $color.mutedForeground,
      ":hover": $color.foreground,
    },
    justifyContent: "start",
    width: "100%",
  },
});

export function Sidebar({ children }: SidebarProps) {
  return <aside {...stylex.props(styles.root)}>{children}</aside>;
}

interface SidebarHeaderProps extends StyleXProps {
  readonly children: React.ReactNode;
}

/** Matches the page header's height. */
export function SidebarHeader({ xstyle, children }: SidebarHeaderProps) {
  return <div {...stylex.props(styles.header, xstyle)}>{children}</div>;
}

interface SidebarContentProps {
  readonly children: React.ReactNode;
}

export function SidebarContent({ children }: SidebarContentProps) {
  return <nav {...stylex.props(styles.content)}>{children}</nav>;
}

interface SidebarGroupProps {
  readonly label: string;
  readonly children: React.ReactNode;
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
  readonly children: React.ReactNode;
  readonly hotkey?: Hotkey | undefined;
  readonly tooltipLabel?: React.ReactNode | undefined;
  readonly tooltip?: TooltipPositionProps | undefined;
};

export function SidebarLink({
  children,
  hotkey,
  tooltipLabel,
  tooltip,
  ...linkProps
}: SidebarLinkProps) {
  const button = (
    <Button
      nativeButton={false}
      variant="ghost"
      xstyle={styles.link}
      render={<Link {...linkProps}>{children}</Link>}
    />
  );

  return (
    <li>
      {tooltipLabel === undefined ? (
        button
      ) : (
        <ShortcutTooltip label={tooltipLabel} hotkey={hotkey} {...tooltip}>
          {button}
        </ShortcutTooltip>
      )}
    </li>
  );
}
