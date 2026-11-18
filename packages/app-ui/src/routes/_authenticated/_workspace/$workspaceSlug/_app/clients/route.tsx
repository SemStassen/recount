import { createFileRoute, Outlet } from "@tanstack/react-router";

import { CreateClientDialog } from "#features/clients/create-client-dialog.tsx";
import { DeleteClientDialog } from "#features/clients/delete-client-dialog.tsx";
import { requireWorkspacePermission } from "#lib/workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/clients"
)({
  beforeLoad: requireWorkspacePermission("manageClients"),
  component: ClientsLayout,
});

function ClientsLayout() {
  return (
    <>
      <Outlet />
      <CreateClientDialog />
      <DeleteClientDialog />
    </>
  );
}
