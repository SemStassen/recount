import { createFileRoute } from "@tanstack/react-router";

import { ActivitiesPage } from "#features/activities/activities-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/activities/"
)({
  component: ActivitiesPage,
});
