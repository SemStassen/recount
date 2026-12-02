import {
  $breakpoint,
  $color,
  $controlHeight,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { $appPageHeader } from "#components/app-page.stylex.ts";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarLink,
} from "#components/app-shell/sidebar.tsx";
import { ShortcutTooltip } from "#components/shortcut-tooltip.tsx";
import { useWorkspacePages } from "#hooks/use-workspace-pages.ts";

import { WorkspaceMenu } from "./workspace-menu.tsx";

const styles = stylex.create({
  // Starts the title after the pinned sidebar toggle. The mobile sheet does not
  // show the toggle. The sidebar's own padding already covers the shell margin.
  header: {
    paddingInlineStart: {
      default: `calc(${$appPageHeader.paddingInline} + ${$controlHeight.sm} + ${$spacing[2]})`,
      [$breakpoint.mobile]: "0px",
    },
  },
  title: {
    fontSize: $fontSize.lg,
    fontWeight: $fontWeight.medium,
  },
  version: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
});

export function AppSidebar() {
  const pages = useWorkspacePages();

  return (
    <Sidebar>
      <SidebarHeader xstyle={styles.header}>
        <div {...stylex.props(styles.title)}>Recount</div>
        <div {...stylex.props(styles.version)}>v0.1</div>
      </SidebarHeader>
      <WorkspaceMenu />
      <SidebarContent>
        <SidebarGroup label="Monitor">
          {pages.map((page) => (
            <ShortcutTooltip
              key={page.to}
              label={`Go to ${page.label}`}
              hotkey={page.hotkey}
              side="right"
            >
              <SidebarLink
                from="/$workspaceSlug"
                to={page.to}
                activeOptions={{ exact: page.to === "/$workspaceSlug" }}
              >
                <page.icon />
                {page.label}
              </SidebarLink>
            </ShortcutTooltip>
          ))}
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
