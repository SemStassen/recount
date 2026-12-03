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
import { useHasWorkspacePermission } from "#hooks/use-has-workspace-permission.ts";
import { workspaceRoutePermissions } from "#lib/require-workspace-permission.ts";

const workspaceSettingsLinks = [
  { to: "/$workspaceSlug/settings/workspace", label: "General" },
  { to: "/$workspaceSlug/settings/members", label: "Members" },
  { to: "/$workspaceSlug/settings/billing", label: "Billing" },
  { to: "/$workspaceSlug/settings/integrations", label: "Integrations" },
  { to: "/$workspaceSlug/settings/imports", label: "Imports" },
] as const;

export function SettingsSidebar() {
  const hasWorkspacePermission = useHasWorkspacePermission();

  const visibleWorkspaceLinks = workspaceSettingsLinks.filter((link) =>
    hasWorkspacePermission(workspaceRoutePermissions[link.to])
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
        {visibleWorkspaceLinks.length > 0 && (
          <SidebarGroup label="Workspace">
            {visibleWorkspaceLinks.map((link) => (
              <SidebarLink key={link.to} from="/$workspaceSlug" to={link.to}>
                {link.label}
              </SidebarLink>
            ))}
          </SidebarGroup>
        )}
      </SidebarContent>
    </Sidebar>
  );
}
