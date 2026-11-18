import { createFileRoute, Outlet } from "@tanstack/react-router";

import { LeaveWorkspaceDialog } from "#features/settings/members/leave-workspace-dialog.tsx";
import { AppShell, AppShellMain, FixedSidebar } from "#shell/app-shell.tsx";

import { SettingsSidebar } from "./-components/settings-sidebar.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings"
)({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AppShell isSidebarOpen>
      <FixedSidebar>
        <SettingsSidebar />
      </FixedSidebar>
      <AppShellMain>
        <Outlet />
      </AppShellMain>
      <LeaveWorkspaceDialog />
    </AppShell>
  );
}
