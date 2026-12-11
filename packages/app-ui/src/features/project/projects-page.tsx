import { Array } from "effect";

import { ActionButton } from "#action/action-button.tsx";
import { listProjectsQuery } from "#atoms/project.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPageHeaderEnd,
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderRow,
  AppPageHeaderStart,
} from "#components/app-page.tsx";

import { createProjectAction } from "./project-actions.ts";
import { ProjectsTable } from "./projects-table.tsx";

export function ProjectsPage() {
  const projects = useWorkspaceQuerySuspense(listProjectsQuery);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderRow>
          <AppPageHeaderStart>
            <AppBreadcrumbs page="Projects" />
          </AppPageHeaderStart>
          <AppPageHeaderEnd>
            <ActionButton
              size="sm"
              action={createProjectAction}
              subject={undefined}
            />
          </AppPageHeaderEnd>
        </AppPageHeaderRow>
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
