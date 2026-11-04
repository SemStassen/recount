import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Array } from "effect";

import { listClientsQuery } from "#atoms/clients.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPageHeaderEnd,
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { useWorkspacePermission } from "#hooks/use-workspace-permission.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import { ClientsTable } from "./clients-table.tsx";
import { createClientDialogHandle } from "./create-client-dialog.tsx";

const handleOpenCreateClientDialog = () => {
  createClientDialogHandle.open(null);
};

export function ClientsPage() {
  const clients = useWorkspaceAtomSuspense(listClientsQuery);
  const canManageCatalog = useWorkspacePermission("manageCatalog");

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppBreadcrumbs page="Clients" />
        </AppPageHeaderStart>
        {canManageCatalog && (
          <AppPageHeaderEnd>
            <Button onClick={handleOpenCreateClientDialog}>
              <Icons.Plus />
              New client
            </Button>
          </AppPageHeaderEnd>
        )}
      </AppPageHeader>
      <AppPageContent width="full">
        <div>
          {Array.isReadonlyArrayNonEmpty(clients) ? (
            <ClientsTable clients={clients} />
          ) : (
            <AppEmptyState
              title="No clients yet"
              description="Create a client to organize tracked time."
            />
          )}
        </div>
      </AppPageContent>
    </AppPage>
  );
}
