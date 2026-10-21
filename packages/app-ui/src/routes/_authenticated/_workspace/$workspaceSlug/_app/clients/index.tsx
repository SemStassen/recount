import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@recount/ui/breadcrumb";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { createFileRoute } from "@tanstack/react-router";
import { Array } from "effect";

import { listClientsQuery } from "#atoms/clients.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPageHeaderEnd,
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { createClientDialogHandle } from "#features/client/create-client-dialog.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import { ClientsTable } from "./-components/clients-table.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/clients/"
)({
  component: RouteComponent,
});

const handleOpenCreateClientDialog = () => {
  createClientDialogHandle.open(null);
};

function RouteComponent() {
  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbPage>Clients</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <Button onClick={handleOpenCreateClientDialog}>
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
              description="Create a client to organize tracked time."
            />
          )}
        </div>
      </AppPageContent>
    </AppPage>
  );
}
