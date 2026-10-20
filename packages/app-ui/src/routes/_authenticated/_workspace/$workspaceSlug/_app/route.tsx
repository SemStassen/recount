import { useAtomValue } from "@effect/atom-react";
import { createFileRoute, Outlet } from "@tanstack/react-router";

import { sidebarOpenAtom } from "#atoms/sidebar.ts";
import { AppShell } from "#components/app-shell/app-shell.tsx";

import { AppSidebar } from "./-components/app-sidebar.tsx";
import { SidebarToggle } from "./-components/sidebar-toggle.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app"
)({
  component: RouteComponent,
});

function RouteComponent() {
  const isSidebarOpen = useAtomValue(sidebarOpenAtom);

  return (
    <AppShell
      sidebar={<AppSidebar />}
      isSidebarOpen={isSidebarOpen}
      sidebarToggle={<SidebarToggle />}
    >
      <Outlet />
    </AppShell>
  );
}
