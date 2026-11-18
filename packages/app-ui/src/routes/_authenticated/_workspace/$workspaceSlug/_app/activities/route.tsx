import { createFileRoute, Outlet } from "@tanstack/react-router";

import { CreateActivityDialog } from "#features/activities/create-activity-dialog.tsx";
import { DeleteActivityDialog } from "#features/activities/delete-activity-dialog.tsx";
import { requireWorkspacePermission } from "#lib/workspace-permission.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/activities"
)({
  beforeLoad: requireWorkspacePermission("manageActivities"),
  component: ActivitiesLayout,
});

function ActivitiesLayout() {
  return (
    <>
      <Outlet />
      <CreateActivityDialog />
      <DeleteActivityDialog />
    </>
  );
}
