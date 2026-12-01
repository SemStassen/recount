import { Array } from "effect";

import { ActionButton } from "#action/action-button.tsx";
import { listActivitiesQuery } from "#atoms/activity.ts";
import { useWorkspaceAtomSuspense } from "#atoms/use-workspace-atom.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPageHeaderEnd,
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
} from "#components/app-page.tsx";

import { ActivitiesTable } from "./activities-table.tsx";
import { createActivityAction } from "./activity-actions.ts";

export function ActivitiesPage() {
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppBreadcrumbs page="Activities" />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <ActionButton action={createActivityAction} subject={undefined} />
        </AppPageHeaderEnd>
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
