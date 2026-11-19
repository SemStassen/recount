import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Array } from "effect";

import { listProjectsQuery } from "#atoms/project.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPageHeaderEnd,
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/use-workspace-atom.ts";

import { createProjectDialogHandle } from "./create-project-dialog.tsx";
import { ProjectsTable } from "./projects-table.tsx";

export function ProjectsPage() {
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppBreadcrumbs page="Projects" />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <Button
            onClick={() => {
              createProjectDialogHandle.open(null);
            }}
          >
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
              description="Create a project to organize time entries."
            />
          )}
        </div>
      </AppPageContent>
    </AppPage>
  );
}
