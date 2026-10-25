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
            label="Profile"
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/profile"
          />
          <SidebarLink
            label="Preferences"
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/preferences"
          />
          <SidebarLink
            label="Recorder"
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/recorder"
          />
          <SidebarLink
            label="Daily review"
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/daily-review"
          />
        </SidebarGroup>
        <SidebarGroup label="Workspace">
          <SidebarLink
            label="General"
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/workspace"
          />
          <SidebarLink
            label="Members"
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/members"
          />
          <SidebarLink
            label="Integrations"
            from="/$workspaceSlug"
            to="/$workspaceSlug/settings/integrations"
          />
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
