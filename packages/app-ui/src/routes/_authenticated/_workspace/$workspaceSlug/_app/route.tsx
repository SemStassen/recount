import { createFileRoute, Outlet } from "@tanstack/react-router";

import { AppShell } from "#components/app-shell/app-shell.tsx";

import { AppSidebar } from "./-components/app-sidebar.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app"
)({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AppShell sidebar={<AppSidebar />} isCollapsible={true}>
      <Outlet />
    </AppShell>
  );
}
