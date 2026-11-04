import type { Activity } from "@recount/domain/activity";
import { MenuItem } from "@recount/ui/menu";
import { Link } from "@tanstack/react-router";
import type { Array } from "effect";

import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";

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
  const activityArchive = useActivityArchive();

  const columns = columnHelper.columns([
    columnHelper.accessor("name", {
      header: "Activity",
      sortFn: "text",
    }),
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
  ]);

  const table = useAppTable(
    {
      columns,
      data: activities,
      getRowId: (activity) => activity.id,
    },
    () => null
  );

  const renderRow = (
    row: ReturnType<typeof table.getRowModel>["rows"][number]
  ) => (
    <table.Row
      key={row.id}
      row={row}
      render={
        <Link
          from="/$workspaceSlug"
          to="/$workspaceSlug/activities/$activityId"
          params={{ activityId: row.original.id }}
        />
      }
    />
  );

  return (
    <table.AppTable>
      <table.Content
        label="Activities"
        columns={`repeat(${columns.length - 1}, 1fr) auto`}
      >
        <table.Header />
        {activities.some((activity) => activity.archivedAt != null) ? (
          <>
            <table.Group label="Active">
              {() =>
                table
                  .getRowModel()
                  .rows.filter((row) => row.original.archivedAt == null)
                  .map(renderRow)
              }
            </table.Group>
            <table.Group label="Archived">
              {() =>
                table
                  .getRowModel()
                  .rows.filter((row) => row.original.archivedAt != null)
                  .map(renderRow)
              }
            </table.Group>
          </>
        ) : (
          <table.Body>
            {() => table.getRowModel().rows.map(renderRow)}
          </table.Body>
        )}
      </table.Content>
    </table.AppTable>
  );
}
