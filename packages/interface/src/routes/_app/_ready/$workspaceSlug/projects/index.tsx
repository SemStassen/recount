import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { createFileRoute } from "@tanstack/react-router";
import { Array } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import { listProjectsQuery } from "#/atoms/projects.ts";
import { useWorkspaceAtomValue } from "#/atoms/workspace-scope.tsx";
import { AppEmptyState } from "#/components/app-empty-state.tsx";
import { AppPage } from "#/components/app-page.tsx";
import { createProjectDialogHandle } from "#/features/project/create-project-dialog.tsx";

import { ProjectsTable } from "./-components/projects-table.tsx";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug/projects/")({
  component: RouteComponent,
});

const handleOpenCreateProjectDialog = () => {
  createProjectDialogHandle.open(null);
};

function RouteComponent() {
  const projects = useWorkspaceAtomValue(listProjectsQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  return (
    <AppPage
      title="Projects"
      description="Organize tracked time by project."
      actions={
        <Button onClick={handleOpenCreateProjectDialog}>
          <Icons.Plus />
          New project
        </Button>
      }
    >
      <div>
        {Array.isReadonlyArrayNonEmpty(projects) ? (
          <ProjectsTable projects={projects} />
        ) : (
          <AppEmptyState
            title="No projects yet"
            description="Create a project to organize tracked time."
          />
        )}
      </div>
    </AppPage>
  );
}
