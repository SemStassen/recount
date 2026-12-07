import { useAtomValue } from "@effect/atom-react";
import { createFileRoute, Outlet } from "@tanstack/react-router";

import { isNavigationSidebarOpenAtom } from "#atoms/device-settings.ts";
import {
  AppShell,
  AppShellMain,
  CollapsibleSidebar,
} from "#components/app-shell/app-shell.tsx";

import { AppSidebar } from "./-components/app-sidebar.tsx";

function RouteComponent() {
  const isNavigationSidebarOpen = useAtomValue(isNavigationSidebarOpenAtom);

  return (
    <AppShell isSidebarOpen={isNavigationSidebarOpen}>
      <CollapsibleSidebar isOpen={isNavigationSidebarOpen}>
        <AppSidebar />
      </CollapsibleSidebar>
      <AppShellMain>
        <Outlet />
      </AppShellMain>
    </AppShell>
  );
}

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app"
)({
  component: RouteComponent,
});
