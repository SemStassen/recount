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
import { useSettingsPages } from "#hooks/use-workspace-pages.ts";

const groups = ["Account", "Workspace"] as const;

export function SettingsSidebar() {
  const pages = useSettingsPages();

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
        {groups.map((group) => {
          const groupPages = pages.filter((page) => page.group === group);

          if (groupPages.length === 0) {
            return null;
          }

          return (
            <SidebarGroup key={group} label={group}>
              {groupPages.map((page) => (
                <SidebarLink key={page.to} from="/$workspaceSlug" to={page.to}>
                  {page.label}
                </SidebarLink>
              ))}
            </SidebarGroup>
          );
        })}
      </SidebarContent>
    </Sidebar>
  );
}
