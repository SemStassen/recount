import { createFileRoute } from "@tanstack/react-router";

import { ProjectRatesPage } from "#features/project/project-rates-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/projects/$projectId/rates"
)({
  component: ProjectRatesPage,
});
