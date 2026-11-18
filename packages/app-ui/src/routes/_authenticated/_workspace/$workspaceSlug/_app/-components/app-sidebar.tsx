import { Icons } from "@recount/ui/icons";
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
import { useWorkspacePermission } from "#hooks/use-workspace-permission.ts";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarLink,
} from "#shell/sidebar.tsx";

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

interface AppSidebarProps {
  readonly onContactSupport: () => void;
}

export function AppSidebar({ onContactSupport }: AppSidebarProps) {
  const canManageProjects = useWorkspacePermission("manageProjects");
  const canManageClients = useWorkspacePermission("manageClients");
  const canManageActivities = useWorkspacePermission("manageActivities");
  const canManageBilling = useWorkspacePermission("manageBilling");

  return (
    <Sidebar>
      <SidebarHeader xstyle={styles.header}>
        <div {...stylex.props(styles.title)}>Recount</div>
        <div {...stylex.props(styles.version)}>v0.1</div>
      </SidebarHeader>
      <WorkspaceMenu onContactSupport={onContactSupport} />
      <SidebarContent>
        <SidebarGroup label="Monitor">
          <SidebarLink
            from="/$workspaceSlug"
            to="/$workspaceSlug"
            activeOptions={{ exact: true }}
          >
            <Icons.Calendar />
            Time entries
          </SidebarLink>
          <SidebarLink from="/$workspaceSlug" to="/$workspaceSlug/reports">
            <Icons.Chart />
            Reports
          </SidebarLink>
          {canManageProjects && (
            <SidebarLink from="/$workspaceSlug" to="/$workspaceSlug/projects">
              <Icons.Folder />
              Projects
            </SidebarLink>
          )}
          {canManageClients && (
            <SidebarLink from="/$workspaceSlug" to="/$workspaceSlug/clients">
              <Icons.UserGroup />
              Clients
            </SidebarLink>
          )}
          {canManageActivities && (
            <SidebarLink from="/$workspaceSlug" to="/$workspaceSlug/activities">
              <Icons.Tag />
              Activities
            </SidebarLink>
          )}
          {canManageBilling && (
            <SidebarLink from="/$workspaceSlug" to="/$workspaceSlug/spend">
              <Icons.Wallet />
              Spend
            </SidebarLink>
          )}
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
