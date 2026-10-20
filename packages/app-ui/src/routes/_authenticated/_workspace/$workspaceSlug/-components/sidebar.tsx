import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { motionStyles } from "@recount/ui/mixins.stylex";
import {
  $color,
  $controlHeight,
  $fontFamily,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import type { LinkOptions } from "@tanstack/react-router";

import { $appShell } from "#components/app-shell.stylex.ts";
import { sidebarOpenAtom } from "#features/sidebar/sidebar-state.ts";
import { SidebarToggle } from "#features/sidebar/sidebar-toggle.tsx";

import { TimerControls } from "./timer-controls.tsx";
import { WorkspaceMenu } from "./workspace-menu.tsx";

interface SidebarGroupProps extends React.ComponentProps<"div"> {
  label: string;
}

function SidebarGroup({ children, label, ...props }: SidebarGroupProps) {
  return (
    <div {...props}>
      <div {...stylex.props(styles.groupLabel)}>{label}</div>
      <SidebarMenu>{children}</SidebarMenu>
    </div>
  );
}

function SidebarMenu(props: React.ComponentProps<"ul">) {
  return <ul {...props} />;
}

function SidebarMenuItem(props: React.ComponentProps<"li">) {
  return <li {...props} />;
}

const NAV_ITEM_GROUPS: Array<{
  label: string;
  items: Array<LinkOptions & { label: string }>;
}> = [
  {
    label: "Monitor",
    items: [
      {
        label: "Time entries",
        from: "/$workspaceSlug",
        to: "/$workspaceSlug",
      },
      {
        label: "Projects",
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/projects",
      },
      {
        label: "Clients",
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/clients",
      },
      {
        label: "Activities",
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/activities",
      },
    ],
  },
  {
    label: "Settings",
    items: [
      {
        label: "Profile",
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/settings/profile",
      },
      {
        label: "Preferences",
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/settings/preferences",
      },
      {
        label: "Recorder",
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/settings/recorder",
      },
      {
        label: "Integrations",
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/settings/integrations",
      },
      {
        label: "Workspace",
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/settings/workspace",
      },
      {
        label: "Members",
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/settings/members",
      },
    ],
  },
];

export function Sidebar() {
  const isOpen = useAtomValue(sidebarOpenAtom);

  return (
    <>
      <div {...stylex.props(styles.toggle)}>
        <SidebarToggle />
      </div>
      <div
        {...stylex.props(
          styles.shell,
          !isOpen && styles.shellCollapsed,
          motionStyles.reducedMotion
        )}
      >
        <aside inert={!isOpen} {...stylex.props(styles.root)}>
          <div {...stylex.props(styles.header)}>
            <div {...stylex.props(styles.headerTitle)}>Recount</div>
            <div {...stylex.props(styles.headerVersion)}>v0.1</div>
          </div>
          <WorkspaceMenu />
          <div {...stylex.props(styles.main)}>
            <nav>
              {NAV_ITEM_GROUPS.map((group) => (
                <SidebarGroup key={group.label} label={group.label}>
                  {group.items.map(({ label, ...linkProps }) => (
                    <SidebarMenuItem key={label}>
                      <Button
                        nativeButton={false}
                        variant="ghost"
                        xstyle={styles.menuItemLink}
                        render={<Link {...linkProps}>{label}</Link>}
                      />
                    </SidebarMenuItem>
                  ))}
                </SidebarGroup>
              ))}
            </nav>
          </div>
          <div {...stylex.props(styles.footer)}>
            <TimerControls />
          </div>
        </aside>
      </div>
    </>
  );
}

const styles = stylex.create({
  // Pinned where the page header's content starts when the sidebar is closed,
  // vertically centered in the header.
  toggle: {
    position: "absolute",
    left: `calc(${$appShell.pageMargin} + ${$appShell.headerPaddingInline})`,
    top: `calc(${$appShell.pageMargin} + (${$appShell.headerHeight} - ${$controlHeight.sm}) / 2)`,
  },
  shell: {
    overflow: "hidden",
    display: "flex",
    flexShrink: 0,
    transitionDuration: "300ms",
    transitionProperty: "width",
    transitionTimingFunction: "cubic-bezier(0.2, 0, 0, 1)",
    width: $appShell.sidebarWidth,
  },
  // Collapsed, the sidebar leaves the same gutter as the page's other margins.
  shellCollapsed: {
    width: $appShell.pageMargin,
  },
  root: {
    padding: $appShell.pageMargin,
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    width: $appShell.sidebarWidth,
  },
  // Starts the title after the pinned toggle.
  header: {
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    minHeight: $appShell.headerHeight,
    paddingLeft: `calc(${$appShell.headerPaddingInline} + ${$controlHeight.sm} + ${$spacing[2]})`,
  },
  headerTitle: {
    fontFamily: $fontFamily.monospace,
    fontSize: $fontSize.lg,
    fontWeight: $fontWeight.medium,
  },
  headerVersion: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  main: {
    flexGrow: 1,
  },
  groupLabel: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  menuItemLink: {
    justifyContent: "start",
    width: "100%",
  },
  footer: {
    display: "flex",
  },
});
