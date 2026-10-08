import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Link } from "@tanstack/react-router";
import type { Array } from "effect";

import type { ProjectView } from "#atoms/projects.ts";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { deleteProjectDialogHandle } from "#features/project/delete-project-dialog.tsx";

const handleOpenDeleteProjectDialog = (id: ProjectView["id"]) => {
  deleteProjectDialogHandle.openWithPayload(id);
};

const columnHelper = createAppColumnHelper<ProjectView>();

const columns = columnHelper.columns([
  columnHelper.accessor("name", {
    header: "Project",
    sortFn: "text",
  }),
  columnHelper.accessor("isBillable", {
    header: "billable",
    sortFn: "boolean",
    cell: ({ row }) => (row.original.isBillable ? "Yes" : "No"),
  }),
  columnHelper.accessor((project) => project.externalProject?.provider, {
    id: "integration",
    header: "Integrations",
    sortFn: "text",
    cell: ({ getValue }) => {
      const value = getValue();

      return value ?? "—";
    },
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
  projects: Array.NonEmptyReadonlyArray<ProjectView>;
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
                row={row}
                render={
                  <Link
                    from="/$workspaceSlug"
                    to="/$workspaceSlug/projects/$projectId"
                    params={{
                      projectId: row.original.id,
                    }}
                  />
                }
              />
            ))
          }
        </table.Body>
      </table.Content>
    </table.AppTable>
  );
}
