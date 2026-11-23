import { Array } from "effect";

import { listProjectsQuery } from "#atoms/project.ts";
import { ActionButton } from "#components/action-button.tsx";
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

import { createProjectAction } from "./project-actions.ts";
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
          <ActionButton action={createProjectAction} subject={undefined} />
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
