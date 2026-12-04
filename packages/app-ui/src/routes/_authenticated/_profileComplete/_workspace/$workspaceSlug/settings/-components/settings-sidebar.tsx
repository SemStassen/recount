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
import { useSettingsPageGroups } from "#hooks/use-app-pages.ts";

export function SettingsSidebar() {
  const pageGroups = useSettingsPageGroups();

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
        {pageGroups.map((group) => (
          <SidebarGroup key={group.label} label={group.label}>
            {group.pages.map((page) => (
              <SidebarLink key={page.to} from="/$workspaceSlug" to={page.to}>
                {page.label}
              </SidebarLink>
            ))}
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  );
}
