import type { Activity } from "@recount/domain/activity";
import { MenuItem } from "@recount/ui/menu";
import { Link } from "@tanstack/react-router";
import type { Array } from "effect";

import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { useWorkspacePermission } from "#hooks/use-workspace-permission.ts";

import { deleteActivityDialogHandle } from "./delete-activity-dialog.tsx";
import { useActivityArchive } from "./use-activity-archive.ts";

const handleOpenDeleteActivityDialog = (id: Activity["id"]) => {
  deleteActivityDialogHandle.openWithPayload(id);
};

const columnHelper = createAppColumnHelper<Activity>();

interface ActivitiesTableProps {
  activities: Array.NonEmptyReadonlyArray<Activity>;
}

export function ActivitiesTable({ activities }: ActivitiesTableProps) {
  const canManageCatalog = useWorkspacePermission("manageCatalog");
  const activityArchive = useActivityArchive();

  const columns = columnHelper.columns([
    columnHelper.accessor("name", {
      header: "Activity",
      sortFn: "text",
    }),
    ...(canManageCatalog
      ? [
          columnHelper.display({
            id: "actions",
            header: "Actions",
            cell: ({ cell, row }) => (
              <cell.MenuCell label={`Actions for ${row.original.name}`}>
                {row.original.archivedAt == null ? (
                  <MenuItem
                    disabled={activityArchive.isPending}
                    onClick={() => {
                      void activityArchive.archive(row.original.id);
                    }}
                  >
                    Archive
                  </MenuItem>
                ) : (
                  <MenuItem
                    disabled={activityArchive.isPending}
                    onClick={() => {
                      void activityArchive.unarchive(row.original.id);
                    }}
                  >
                    Unarchive
                  </MenuItem>
                )}
                <MenuItem
                  onClick={() => {
                    handleOpenDeleteActivityDialog(row.original.id);
                  }}
                >
                  Delete
                </MenuItem>
              </cell.MenuCell>
            ),
          }),
        ]
      : []),
  ]);

  const table = useAppTable(
    {
      columns,
      data: activities,
      getRowId: (activity) => activity.id,
    },
    () => null
  );

  return (
    <table.AppTable>
      <table.Content
        label="Activities"
        columns={
          canManageCatalog
            ? `repeat(${columns.length - 1}, 1fr) auto`
            : `repeat(${columns.length}, 1fr)`
        }
      >
        <table.Header />
        <table.Body
          rows={() => table.getRowModel().rows}
          groups={["Active", "Archived"]}
          groupBy={(activity) =>
            activity.archivedAt == null ? "Active" : "Archived"
          }
        >
          {(row) => (
            <table.Row
              key={row.id}
              row={row}
              render={
                canManageCatalog ? (
                  <Link
                    from="/$workspaceSlug"
                    to="/$workspaceSlug/activities/$activityId"
                    params={{ activityId: row.original.id }}
                  />
                ) : undefined
              }
            />
          )}
        </table.Body>
      </table.Content>
    </table.AppTable>
  );
}
