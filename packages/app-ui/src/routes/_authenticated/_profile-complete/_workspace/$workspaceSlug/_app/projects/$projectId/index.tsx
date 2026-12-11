import { createFileRoute } from "@tanstack/react-router";

import { ProjectDetailPage } from "#features/project/project-detail-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/projects/$projectId/"
)({
  component: ProjectDetailPage,
});
