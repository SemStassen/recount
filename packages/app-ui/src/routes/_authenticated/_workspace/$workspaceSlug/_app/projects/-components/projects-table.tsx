import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import { $radius, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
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
    header: "Name",
    sortFn: "text",
    cell: ({ row }) => (
      <div {...stylex.props(styles.nameColumnCell)}>
        <div {...stylex.props(styles.colorSwatch(row.original.color))} />
        <div>{row.original.name}</div>
      </div>
    ),
  }),
  columnHelper.accessor("isBillable", {
    header: "Billable",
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
    // Rows are links, so clicks in the menu must not reach the row.
    cell: ({ row }) => (
      <Menu>
        <MenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Actions for ${row.original.name}`}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
            >
              <Icons.DotsVertical aria-hidden="true" />
            </Button>
          }
        />
        <MenuContent
          align="end"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          <MenuItem
            onClick={() => {
              handleOpenDeleteProjectDialog(row.original.id);
            }}
          >
            Delete
          </MenuItem>
        </MenuContent>
      </Menu>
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
      <table.Content label="Projects" columns="1fr 1fr 1fr auto">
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

const styles = stylex.create({
  nameColumnCell: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
  colorSwatch: (color: string) => ({
    borderRadius: $radius.full,
    backgroundColor: color,
    height: 24,
    width: 24,
  }),
});
