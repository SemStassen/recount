import { createFileRoute, Outlet } from "@tanstack/react-router";

import {
  AppShell,
  AppShellMain,
  FixedSidebar,
} from "#components/app-shell/app-shell.tsx";

import { SettingsSidebar } from "./-components/settings-sidebar.tsx";

function RouteComponent() {
  return (
    <AppShell isSidebarOpen={true}>
      <FixedSidebar>
        <SettingsSidebar />
      </FixedSidebar>
      <AppShellMain>
        <Outlet />
      </AppShellMain>
    </AppShell>
  );
}

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/settings"
)({
  component: RouteComponent,
});
