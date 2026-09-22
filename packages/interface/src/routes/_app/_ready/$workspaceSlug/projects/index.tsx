import { useAtomValue } from "@effect/atom-react";
import type { ProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { createFileRoute } from "@tanstack/react-router";
import { AsyncResult } from "effect/unstable/reactivity";

import { listProjectsQuery } from "#/atoms/project-atoms.ts";
import { AppEmptyState } from "#/components/app-empty-state.tsx";
import { AppPage } from "#/components/app-page.tsx";
import { createProjectDialogHandle } from "#/features/project/create-project-dialog.tsx";
import { deleteProjectDialogHandle } from "#/features/project/delete-project-dialog.tsx";
import { createAppColumnHelper, useAppTable } from "#/tables/app-table.tsx";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug/projects/")({
  component: RouteComponent,
});

const handleOpenCreateProjectDialog = () => {
  createProjectDialogHandle.open(null);
};

const handleOpenDeleteProjectDialog = (id: ProjectId) => {
  deleteProjectDialogHandle.openWithPayload(id);
};

const columnHelper = createAppColumnHelper<{
  id: ProjectId;
  name: string;
}>();

const columns = columnHelper.columns([
  columnHelper.accessor("name", {
    header: "Project",
    sortFn: "text",
  }),
  columnHelper.display({
    id: "actions",
    header: "Actions",
    cell: ({ row }) => (
      <Button
        type="button"
        variant="ghost"
        aria-label={`Delete ${row.original.name}`}
        onClick={() => {
          handleOpenDeleteProjectDialog(row.original.id);
        }}
      >
        <Icons.Close />
      </Button>
    ),
  }),
]);

function RouteComponent() {
  const { workspace } = Route.useRouteContext();

  const projects = useAtomValue(listProjectsQuery(workspace.id)).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const table = useAppTable(
    {
      columns,
      data: projects,
      getRowId: (project) => project.id,
    },
    () => null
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
        {projects.length === 0 ? (
          <AppEmptyState
            title="No projects yet"
            description="Create a project to organize tracked time."
          />
        ) : (
          <table.AppTable>
            <table.Content label="Projects" />
          </table.AppTable>
        )}
      </div>
    </AppPage>
  );
}
