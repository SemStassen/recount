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

import { listActivitiesQuery } from "#atoms/activities.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPageHeaderEnd,
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { createActivityDialogHandle } from "#features/activity/create-activity-dialog.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import { ActivitiesTable } from "./-components/activities-table.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/activities/"
)({
  component: RouteComponent,
});

const handleOpenCreateActivityDialog = () => {
  createActivityDialogHandle.open(null);
};

function RouteComponent() {
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbPage>Activities</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <Button onClick={handleOpenCreateActivityDialog}>
            <Icons.Plus />
            New activity
          </Button>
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
