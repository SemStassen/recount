import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { createFileRoute } from "@tanstack/react-router";
import { Array } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomValue } from "#atoms/workspace-scope.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPageHeaderEnd,
  AppPageBreadcrumbs,
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { createProjectDialogHandle } from "#features/project/create-project-dialog.tsx";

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
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppPageBreadcrumbs>
            <span aria-current="page">Projects</span>
          </AppPageBreadcrumbs>
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <Button onClick={handleOpenCreateProjectDialog}>
            <Icons.Plus />
            New project
          </Button>
        </AppPageHeaderEnd>
      </AppPageHeader>
      <AppPageContent size="full">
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
      </AppPageContent>
    </AppPage>
  );
}
