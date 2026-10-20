import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { createFileRoute } from "@tanstack/react-router";
import { Array } from "effect";
import { AsyncResult } from "effect/reactivity";

import { listProjectsQuery } from "#atoms/projects.ts";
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
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";

import { ProjectsTable } from "./-components/projects-table.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects/"
)({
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
      <AppPageContent width="full">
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
