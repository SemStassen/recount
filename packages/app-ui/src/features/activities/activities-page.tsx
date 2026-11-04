import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Array } from "effect";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPageHeaderEnd,
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { useWorkspacePermission } from "#hooks/use-workspace-permission.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import { ActivitiesTable } from "./activities-table.tsx";
import { createActivityDialogHandle } from "./create-activity-dialog.tsx";

const handleOpenCreateActivityDialog = () => {
  createActivityDialogHandle.open(null);
};

export function ActivitiesPage() {
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);
  const canManageCatalog = useWorkspacePermission("manageCatalog");

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppBreadcrumbs page="Activities" />
        </AppPageHeaderStart>
        {canManageCatalog && (
          <AppPageHeaderEnd>
            <Button onClick={handleOpenCreateActivityDialog}>
              <Icons.Plus />
              New activity
            </Button>
          </AppPageHeaderEnd>
        )}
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
