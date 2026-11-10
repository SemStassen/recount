import { createFileRoute } from "@tanstack/react-router";

import { ProjectsPage } from "#features/projects/projects-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects/"
)({
  component: ProjectsPage,
});
