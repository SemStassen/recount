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

export function SettingsSidebar() {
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
            to="/$workspaceSlug/settings/recorder"
          >
            Recorder
          </SidebarLink>
        </SidebarGroup>
        <SidebarGroup label="Workspace">
          <SidebarLink
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/workspace"
          >
            General
          </SidebarLink>
          <SidebarLink
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/members"
          >
            Members
          </SidebarLink>
          <SidebarLink
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/billing"
          >
            Billing
          </SidebarLink>
          <SidebarLink
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/integrations"
          >
            Integrations
          </SidebarLink>
          <SidebarLink
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/imports"
          >
            Imports
          </SidebarLink>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
