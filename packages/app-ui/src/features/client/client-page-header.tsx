import { Tabs, TabsIndicator, TabsList, TabsTab } from "@recount/ui/tabs";
import { getRouteApi, Link, useMatchRoute } from "@tanstack/react-router";
import { Option } from "effect";

import { RecordActions } from "#action/record-actions.tsx";
import { getViewableBillingQuery } from "#atoms/billing.ts";
import { getClientQuery } from "#atoms/client.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import {
  AppPageHeader,
  AppPageHeaderEnd,
  AppPageHeaderRow,
  AppPageHeaderStart,
  AppPageHeaderToolbar,
} from "#components/app-page.tsx";

import { clientActions } from "./client-actions.ts";

const clientRoute = getRouteApi(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/clients/$clientId"
);

interface ClientPageHeaderProps {
  readonly toolbarEnd?: React.ReactNode;
}

export function ClientPageHeader({ toolbarEnd }: ClientPageHeaderProps) {
  const { clientId } = clientRoute.useParams();
  const matchRoute = useMatchRoute();

  const client = useWorkspaceQuerySuspense((workspaceId) =>
    getClientQuery(workspaceId, { id: clientId })
  );

  const viewableBilling = useWorkspaceQuerySuspense(getViewableBillingQuery);

  const activeTab =
    matchRoute({
      from: "/$workspaceSlug/clients/$clientId",
      to: "/$workspaceSlug/clients/$clientId/rates",
    }) === false
      ? "overview"
      : "rates";

  return (
    <AppPageHeader>
      <AppPageHeaderRow>
        <AppPageHeaderStart>
          <AppBreadcrumbs
            links={[
              {
                label: "Clients",
                linkOptions: {
                  from: "/$workspaceSlug",
                  to: "/$workspaceSlug/clients",
                },
              },
            ]}
            page={client.name}
          />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <RecordActions
            id={client.id}
            title={client.name}
            actions={clientActions}
            subject={client}
            variant="ghost"
          />
        </AppPageHeaderEnd>
      </AppPageHeaderRow>
      <AppPageHeaderToolbar>
        <Tabs variant="ghost" value={activeTab}>
          <TabsList aria-label="Client sections">
            <TabsTab
              value="overview"
              nativeButton={false}
              render={
                <Link
                  from="/$workspaceSlug/clients/$clientId"
                  to="/$workspaceSlug/clients/$clientId"
                  activeOptions={{ exact: true }}
                >
                  Overview
                </Link>
              }
            />
            {Option.isSome(viewableBilling) && (
              <TabsTab
                value="rates"
                nativeButton={false}
                render={
                  <Link
                    from="/$workspaceSlug/clients/$clientId"
                    to="/$workspaceSlug/clients/$clientId/rates"
                  >
                    Rates
                  </Link>
                }
              />
            )}
            <TabsIndicator />
          </TabsList>
        </Tabs>
        {toolbarEnd != null && (
          <AppPageHeaderEnd>{toolbarEnd}</AppPageHeaderEnd>
        )}
      </AppPageHeaderToolbar>
    </AppPageHeader>
  );
}
