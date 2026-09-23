import type { ProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Link } from "@tanstack/react-router";
import type { Array } from "effect";

import { deleteProjectDialogHandle } from "#/features/project/delete-project-dialog.tsx";
import { createAppColumnHelper, useAppTable } from "#/tables/app-table.tsx";

interface Project {
  id: ProjectId;
  name: string;
  isBillable: boolean;
}

const handleOpenDeleteProjectDialog = (id: ProjectId) => {
  deleteProjectDialogHandle.openWithPayload(id);
};

const columnHelper = createAppColumnHelper<Project>();

const columns = columnHelper.columns([
  columnHelper.accessor("name", {
    header: "Project",
    sortFn: "text",
  }),
  columnHelper.accessor("isBillable", {
    header: "billable",
    sortFn: "boolean",
  }),
  columnHelper.display({
    id: "actions",
    header: "Actions",
    cell: ({ row }) => (
      <Button
        type="button"
        variant="ghost"
        aria-label={`Delete ${row.original.name}`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          handleOpenDeleteProjectDialog(row.original.id);
        }}
      >
        <Icons.Close />
      </Button>
    ),
  }),
]);

interface ProjectsTableProps {
  projects: Array.NonEmptyReadonlyArray<Project>;
}

export function ProjectsTable({ projects }: ProjectsTableProps) {
  const table = useAppTable(
    {
      columns,
      data: projects,
      getRowId: (project) => project.id,
    },
    () => null
  );

  return (
    <table.AppTable>
      <table.Content label="Projects">
        <table.Header />
        <table.Body>
          {() =>
            table.getRowModel().rows.map((row) => (
              <table.Row
                key={row.id}
                render={
                  <Link
                    from="/$workspaceSlug"
                    to="/$workspaceSlug/projects/$projectId"
                    params={{
                      projectId: row.original.id,
                    }}
                  />
                }
              >
                {row.getAllCells().map((cell) => (
                  <table.Cell key={cell.id}>
                    <table.FlexRender cell={cell} />
                  </table.Cell>
                ))}
              </table.Row>
            ))
          }
        </table.Body>
      </table.Content>
    </table.AppTable>
  );
}
