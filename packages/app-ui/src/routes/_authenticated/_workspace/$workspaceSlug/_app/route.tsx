import { useAtom } from "@effect/atom-react";
import { createFileRoute, Outlet } from "@tanstack/react-router";

import { sidebarOpenAtom } from "#atoms/settings.ts";
import { SupportDialog } from "#features/support/support-dialog.tsx";
import { useDialogHandle } from "#hooks/use-dialog-handle.ts";
import {
  AppShell,
  AppShellMain,
  CollapsibleSidebar,
} from "#shell/app-shell.tsx";

import { AppSidebar } from "./-components/app-sidebar.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app"
)({
  component: AppLayout,
});

function AppLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useAtom(sidebarOpenAtom);
  const supportDialog = useDialogHandle();

  return (
    <AppShell isSidebarOpen={isSidebarOpen}>
      <CollapsibleSidebar
        isOpen={isSidebarOpen}
        onOpenChange={setIsSidebarOpen}
      >
        <AppSidebar
          onContactSupport={() => {
            supportDialog.open(null);
          }}
        />
      </CollapsibleSidebar>
      <AppShellMain>
        <Outlet />
      </AppShellMain>
      <SupportDialog handle={supportDialog} />
    </AppShell>
  );
}
