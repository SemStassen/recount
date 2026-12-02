import { useAtomValue } from "@effect/atom-react";
import { createFileRoute, Outlet } from "@tanstack/react-router";

import { isSidebarOpenAtom } from "#atoms/device-settings.ts";
import {
  AppShell,
  AppShellMain,
  CollapsibleSidebar,
} from "#components/app-shell/app-shell.tsx";

import { AppSidebar } from "./-components/app-sidebar.tsx";

function RouteComponent() {
  const isSidebarOpen = useAtomValue(isSidebarOpenAtom);

  return (
    <AppShell isSidebarOpen={isSidebarOpen}>
      <CollapsibleSidebar isOpen={isSidebarOpen}>
        <AppSidebar />
      </CollapsibleSidebar>
      <AppShellMain>
        <Outlet />
      </AppShellMain>
    </AppShell>
  );
}

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app"
)({
  component: RouteComponent,
});
