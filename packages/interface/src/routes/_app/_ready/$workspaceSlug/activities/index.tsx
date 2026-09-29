import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { createFileRoute } from "@tanstack/react-router";
import { Array } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { useWorkspaceAtomValue } from "#atoms/workspace-scope.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPageHeaderEnd,
  AppPageBreadcrumbs,
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { createActivityDialogHandle } from "#features/activity/create-activity-dialog.tsx";

import { ActivitiesTable } from "./-components/activities-table.tsx";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug/activities/")(
  {
    component: RouteComponent,
  }
);

const handleOpenCreateActivityDialog = () => {
  createActivityDialogHandle.open(null);
};

function RouteComponent() {
  const activities = useWorkspaceAtomValue(listActivitiesQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppPageBreadcrumbs>
            <span aria-current="page">Activities</span>
          </AppPageBreadcrumbs>
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <Button onClick={handleOpenCreateActivityDialog}>
            <Icons.Plus />
            New activity
          </Button>
        </AppPageHeaderEnd>
      </AppPageHeader>
      <AppPageContent size="full">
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
