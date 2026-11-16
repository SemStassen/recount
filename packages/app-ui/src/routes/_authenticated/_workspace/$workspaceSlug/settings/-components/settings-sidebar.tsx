import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Link } from "@tanstack/react-router";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarLink,
} from "#components/app-shell/sidebar.tsx";
import { useWorkspacePermission } from "#hooks/use-workspace-permission.ts";

export function SettingsSidebar() {
  const canManageWorkspace = useWorkspacePermission("manageWorkspace");
  const canManageBilling = useWorkspacePermission("manageBilling");
  const canManageIntegrations = useWorkspacePermission("manageIntegrations");
  const canManageImports = useWorkspacePermission("manageImports");

  const canManageWorkspaceMembers = useWorkspacePermission(
    "manageWorkspaceMembers"
  );

  return (
    <Sidebar>
      <SidebarHeader>
        <Button
          nativeButton={false}
          variant="ghost"
          render={
            <Link from="/$workspaceSlug" to="/$workspaceSlug">
              <Icons.ChevronLeft />
              Back to app
            </Link>
          }
        />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup label="Account">
          <SidebarLink
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/profile"
          >
            Profile
          </SidebarLink>
          <SidebarLink
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/preferences"
          >
            Preferences
          </SidebarLink>
          <SidebarLink
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/recorded-activity"
          >
            Recorded activity
          </SidebarLink>
        </SidebarGroup>
        {(canManageWorkspace ||
          canManageWorkspaceMembers ||
          canManageBilling ||
          canManageIntegrations ||
          canManageImports) && (
          <SidebarGroup label="Workspace">
            {canManageWorkspace && (
              <SidebarLink
                from="/$workspaceSlug"
                to="/$workspaceSlug/settings/workspace"
              >
                General
              </SidebarLink>
            )}
            {canManageWorkspaceMembers && (
              <SidebarLink
                from="/$workspaceSlug"
                to="/$workspaceSlug/settings/members"
              >
                Members
              </SidebarLink>
            )}
            {canManageBilling && (
              <SidebarLink
                from="/$workspaceSlug"
                to="/$workspaceSlug/settings/billing"
              >
                Billing
              </SidebarLink>
            )}
            {canManageIntegrations && (
              <SidebarLink
                from="/$workspaceSlug"
                to="/$workspaceSlug/settings/integrations"
              >
                Integrations
              </SidebarLink>
            )}
            {canManageImports && (
              <SidebarLink
                from="/$workspaceSlug"
                to="/$workspaceSlug/settings/imports"
              >
                Imports
              </SidebarLink>
            )}
          </SidebarGroup>
        )}
      </SidebarContent>
    </Sidebar>
  );
}
