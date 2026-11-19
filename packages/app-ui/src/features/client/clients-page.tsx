import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Array } from "effect";

import { listClientsQuery } from "#atoms/client.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPageHeaderEnd,
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/use-workspace-atom.ts";

import { ClientsTable } from "./clients-table.tsx";
import { createClientDialogHandle } from "./create-client-dialog.tsx";

export function ClientsPage() {
  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppBreadcrumbs page="Clients" />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <Button
            onClick={() => {
              createClientDialogHandle.open(null);
            }}
          >
            <Icons.Plus />
            New client
          </Button>
        </AppPageHeaderEnd>
      </AppPageHeader>
      <AppPageContent width="full">
        <div>
          {Array.isReadonlyArrayNonEmpty(clients) ? (
            <ClientsTable clients={clients} />
          ) : (
            <AppEmptyState
              title="No clients yet"
              description="Create a client to organize time entries."
            />
          )}
        </div>
      </AppPageContent>
    </AppPage>
  );
}
