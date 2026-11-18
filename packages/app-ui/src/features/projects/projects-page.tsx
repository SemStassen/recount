import type { ProjectId } from "@recount/kernel";
import { Array } from "effect";

import { listProjectsQuery } from "#atoms/projects.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPageHeaderEnd,
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { useDialogHandle } from "#hooks/use-dialog-handle.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import { CreateProjectDialog } from "./create-project-dialog.tsx";
import { DeleteProjectDialog } from "./delete-project-dialog.tsx";
import { ProjectsTable } from "./projects-table.tsx";

interface ProjectsPageProps {
  readonly onProjectCreated: (projectId: ProjectId) => void;
}

export function ProjectsPage({ onProjectCreated }: ProjectsPageProps) {
  const deleteProjectDialog = useDialogHandle<ProjectId>();
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppBreadcrumbs page="Projects" />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <CreateProjectDialog onCreated={onProjectCreated} />
        </AppPageHeaderEnd>
      </AppPageHeader>
      <AppPageContent width="full">
        <div>
          {Array.isReadonlyArrayNonEmpty(projects) ? (
            <ProjectsTable
              projects={projects}
              onDeleteProject={(projectId) => {
                deleteProjectDialog.openWithPayload(projectId);
              }}
            />
          ) : (
            <AppEmptyState
              title="No projects yet"
              description="Create a project to organize time entries."
            />
          )}
        </div>
      </AppPageContent>
      <DeleteProjectDialog handle={deleteProjectDialog} />
    </AppPage>
  );
}
