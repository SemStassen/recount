import { createFileRoute } from "@tanstack/react-router";

import { ProjectsPage } from "#features/projects/projects-page.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects/"
)({
  component: ProjectsRoute,
});

function ProjectsRoute() {
  const navigate = Route.useNavigate();

  return (
    <ProjectsPage
      onProjectCreated={(projectId) => {
        void navigate({
          to: "/$workspaceSlug/projects/$projectId",
          params: { projectId },
        });
      }}
    />
  );
}
