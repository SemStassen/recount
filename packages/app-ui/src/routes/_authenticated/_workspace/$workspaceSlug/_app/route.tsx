import { useAtom } from "@effect/atom-react";
import { createFileRoute, Outlet } from "@tanstack/react-router";

import { sidebarOpenAtom } from "#atoms/settings.ts";
import { AppShell, AppShellMain } from "#components/app-shell/app-shell.tsx";
import { CollapsibleSidebar } from "#components/app-shell/sidebar.tsx";

import { AppSidebar } from "./-components/app-sidebar.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app"
)({
  component: RouteComponent,
});

function RouteComponent() {
  const [isSidebarOpen, setIsSidebarOpen] = useAtom(sidebarOpenAtom);

  return (
    <AppShell isSidebarBeside={isSidebarOpen}>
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
