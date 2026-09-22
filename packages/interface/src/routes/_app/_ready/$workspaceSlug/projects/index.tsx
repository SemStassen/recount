import { useAtomValue } from "@effect/atom-react";
import type { ProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { createFileRoute } from "@tanstack/react-router";
import { AsyncResult } from "effect/unstable/reactivity";

import { listProjectsQuery } from "#/atoms/project-atoms.ts";
import { AppEmptyState } from "#/components/app-empty-state.tsx";
import { createProjectDialogHandle } from "#/features/project/create-project-dialog.tsx";
import { deleteProjectDialogHandle } from "#/features/project/delete-project-dialog.tsx";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug/projects/")({
  component: RouteComponent,
});

const handleOpenCreateProjectDialog = () => {
  createProjectDialogHandle.open(null);
};

const handleOpenDeleteProjectDialog = (id: ProjectId) => {
  deleteProjectDialogHandle.openWithPayload(id);
};

function RouteComponent() {
  const { workspace } = Route.useRouteContext();

  const projects = useAtomValue(listProjectsQuery(workspace.id)).pipe(
    AsyncResult.getOrElse(() => [])
  );

  return (
    <div>
      <Button variant="ghost" onClick={handleOpenCreateProjectDialog}>
        <Icons.Plus />
        new project
      </Button>
      <div>
        {projects.length === 0 ? (
          <AppEmptyState
            title="No projects yet"
            description="Create a project to organize tracked time."
          />
        ) : (
          <ul>
            {projects.map((project) => (
              <li key={project.id}>
                {project.name}
                <Button
                  onClick={() => {
                    handleOpenDeleteProjectDialog(project.id);
                  }}
                >
                  <Icons.Close />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
