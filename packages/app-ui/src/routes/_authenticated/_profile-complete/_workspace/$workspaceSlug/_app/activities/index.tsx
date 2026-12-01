import { createFileRoute } from "@tanstack/react-router";

import { ActivitiesPage } from "#features/activity/activities-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/activities/"
)({
  component: ActivitiesPage,
});
