import { createFileRoute } from "@tanstack/react-router";

import { ProjectsPage } from "#features/project/projects-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/projects/"
)({
  component: ProjectsPage,
});
