import { Array } from "effect";

import { listClientsQuery } from "#atoms/client.ts";
import { ActionButton } from "#components/action-button.tsx";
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

import { createClientAction } from "./client-actions.ts";
import { ClientsTable } from "./clients-table.tsx";

export function ClientsPage() {
  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppBreadcrumbs page="Clients" />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <ActionButton action={createClientAction} subject={undefined} />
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
