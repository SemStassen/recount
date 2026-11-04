import type { Activity } from "@recount/domain/activity";
import { MenuItem } from "@recount/ui/menu";
import { Link } from "@tanstack/react-router";
import type { Array } from "effect";

import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { deleteActivityDialogHandle } from "#features/activity/delete-activity-dialog.tsx";

const handleOpenDeleteActivityDialog = (id: Activity["id"]) => {
  deleteActivityDialogHandle.openWithPayload(id);
};

const columnHelper = createAppColumnHelper<Activity>();

const columns = columnHelper.columns([
  columnHelper.accessor("name", {
    header: "Activity",
    sortFn: "text",
  }),
  columnHelper.display({
    id: "status",
    header: "Status",
    cell: ({ row }) =>
      row.original.archivedAt === null ? "Active" : "Archived",
  }),
  columnHelper.display({
    id: "actions",
    header: "Actions",
    cell: ({ cell, row }) => (
      <cell.MenuCell label={`Actions for ${row.original.name}`}>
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

interface ActivitiesTableProps {
  activities: Array.NonEmptyReadonlyArray<Activity>;
}

export function ActivitiesTable({ activities }: ActivitiesTableProps) {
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
        columns={`repeat(${columns.length - 1}, 1fr) auto`}
      >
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
                    to="/$workspaceSlug/activities/$activityId"
                    params={{
                      activityId: row.original.id,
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
