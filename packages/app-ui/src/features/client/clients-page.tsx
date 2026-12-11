import { Array } from "effect";

import { ActionButton } from "#action/action-button.tsx";
import { listClientsQuery } from "#atoms/client.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPageHeaderEnd,
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderRow,
  AppPageHeaderStart,
} from "#components/app-page.tsx";

import { createClientAction } from "./client-actions.ts";
import { ClientsTable } from "./clients-table.tsx";

export function ClientsPage() {
  const clients = useWorkspaceQuerySuspense(listClientsQuery);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderRow>
          <AppPageHeaderStart>
            <AppBreadcrumbs page="Clients" />
          </AppPageHeaderStart>
          <AppPageHeaderEnd>
            <ActionButton
              size="sm"
              action={createClientAction}
              subject={undefined}
            />
          </AppPageHeaderEnd>
        </AppPageHeaderRow>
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
