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
import { useWorkspacePages } from "#hooks/use-app-pages.ts";
import { goToWorkspacePageLabel } from "#lib/go-to-workspace-page-label.ts";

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
            <SidebarLink
              key={page.to}
              from="/$workspaceSlug"
              to={page.to}
              activeOptions={{ exact: page.to === "/$workspaceSlug" }}
              tooltip={{
                label: goToWorkspacePageLabel(page),
                hotkey: page.hotkey,
                side: "right",
              }}
            >
              <page.icon />
              {page.label}
            </SidebarLink>
          ))}
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
