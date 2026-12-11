import { Array } from "effect";

import { ActionButton } from "#action/action-button.tsx";
import { listActivitiesQuery } from "#atoms/activity.ts";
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

import { ActivitiesTable } from "./activities-table.tsx";
import { createActivityAction } from "./activity-actions.ts";

export function ActivitiesPage() {
  const activities = useWorkspaceQuerySuspense(listActivitiesQuery);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderRow>
          <AppPageHeaderStart>
            <AppBreadcrumbs page="Activities" />
          </AppPageHeaderStart>
          <AppPageHeaderEnd>
            <ActionButton
              size="sm"
              action={createActivityAction}
              subject={undefined}
            />
          </AppPageHeaderEnd>
        </AppPageHeaderRow>
      </AppPageHeader>
      <AppPageContent width="full">
        <div>
          {Array.isReadonlyArrayNonEmpty(activities) ? (
            <ActivitiesTable activities={activities} />
          ) : (
            <AppEmptyState
              title="No activities yet"
              description="Create activities such as Design, Development, or Project Management."
            />
          )}
        </div>
      </AppPageContent>
    </AppPage>
  );
}
