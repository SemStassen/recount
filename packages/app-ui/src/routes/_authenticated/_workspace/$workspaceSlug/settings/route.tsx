import { createFileRoute, Outlet } from "@tanstack/react-router";

import { AppShell, AppShellMain } from "#components/app-shell/app-shell.tsx";
import { FixedSidebar } from "#components/app-shell/sidebar.tsx";

import { SettingsSidebar } from "./-components/settings-sidebar.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings"
)({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AppShell isSidebarBeside={true}>
      <FixedSidebar>
        <SettingsSidebar />
      </FixedSidebar>
      <AppShellMain>
        <Outlet />
      </AppShellMain>
    </AppShell>
  );
}
