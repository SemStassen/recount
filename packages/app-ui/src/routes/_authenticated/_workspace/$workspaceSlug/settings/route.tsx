import { createFileRoute, Outlet } from "@tanstack/react-router";

import { AppShell, AppShellMain } from "#components/app-shell/app-shell.tsx";

import { SettingsSidebar } from "./-components/settings-sidebar.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings"
)({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AppShell>
      <SettingsSidebar />
      <AppShellMain>
        <Outlet />
      </AppShellMain>
    </AppShell>
  );
}
