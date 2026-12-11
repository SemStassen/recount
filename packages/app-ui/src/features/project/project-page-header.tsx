import { Tabs, TabsIndicator, TabsList, TabsTab } from "@recount/ui/tabs";
import { getRouteApi, Link, useMatchRoute } from "@tanstack/react-router";
import { Option } from "effect";

import { RecordActions } from "#action/record-actions.tsx";
import { getViewableBillingQuery } from "#atoms/billing.ts";
import { getProjectQuery } from "#atoms/project.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import {
  AppPageHeader,
  AppPageHeaderEnd,
  AppPageHeaderRow,
  AppPageHeaderStart,
  AppPageHeaderToolbar,
} from "#components/app-page.tsx";

import { projectActions } from "./project-actions.ts";

const projectRoute = getRouteApi(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/projects/$projectId"
);

interface ProjectPageHeaderProps {
  readonly toolbarEnd?: React.ReactNode;
}

export function ProjectPageHeader({ toolbarEnd }: ProjectPageHeaderProps) {
  const { projectId } = projectRoute.useParams();
  const matchRoute = useMatchRoute();

  const project = useWorkspaceQuerySuspense((workspaceId) =>
    getProjectQuery(workspaceId, { id: projectId })
  );

  const viewableBilling = useWorkspaceQuerySuspense(getViewableBillingQuery);

  const activeTab =
    matchRoute({
      from: "/$workspaceSlug/projects/$projectId",
      to: "/$workspaceSlug/projects/$projectId/rates",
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
                label: "Projects",
                linkOptions: {
                  from: "/$workspaceSlug",
                  to: "/$workspaceSlug/projects",
                },
              },
            ]}
            page={project.name}
          />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <RecordActions
            id={project.id}
            title={project.name}
            actions={projectActions}
            subject={project}
            variant="ghost"
          />
        </AppPageHeaderEnd>
      </AppPageHeaderRow>
      <AppPageHeaderToolbar>
        <Tabs variant="ghost" value={activeTab}>
          <TabsList aria-label="Project sections">
            <TabsTab
              value="overview"
              nativeButton={false}
              render={
                <Link
                  from="/$workspaceSlug/projects/$projectId"
                  to="/$workspaceSlug/projects/$projectId"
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
                    from="/$workspaceSlug/projects/$projectId"
                    to="/$workspaceSlug/projects/$projectId/rates"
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
