import { useAtom } from "@effect/atom-react";
import { createFileRoute, Outlet } from "@tanstack/react-router";

import { isSidebarOpenAtom } from "#atoms/device-settings.ts";
import {
  AppShell,
  AppShellMain,
  CollapsibleSidebar,
} from "#components/app-shell/app-shell.tsx";

import { AppSidebar } from "./-components/app-sidebar.tsx";

function RouteComponent() {
  const [isSidebarOpen, setIsSidebarOpen] = useAtom(isSidebarOpenAtom);

  return (
    <AppShell isSidebarOpen={isSidebarOpen}>
      <CollapsibleSidebar
        isOpen={isSidebarOpen}
        onOpenChange={setIsSidebarOpen}
      >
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
