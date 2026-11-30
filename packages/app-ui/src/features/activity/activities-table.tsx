import type { Activity } from "@recount/domain/activity";
import type { ActivityId } from "@recount/kernel";
import { MenuItem } from "@recount/ui/menu";
import { Link } from "@tanstack/react-router";
import type { Array } from "effect";

import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { usePendingRows } from "#hooks/use-pending-rows.ts";

import { deleteActivityDialogHandle } from "./delete-activity-dialog.tsx";
import { useActivityArchive } from "./use-activity-archive.ts";

const columnHelper = createAppColumnHelper<Activity>();

interface ActivitiesTableProps {
  activities: Array.NonEmptyReadonlyArray<Activity>;
}

export function ActivitiesTable({ activities }: ActivitiesTableProps) {
  const { archive, unarchive } = useActivityArchive();
  const { isRowPending, runForRow } = usePendingRows<ActivityId>();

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
              disabled={isRowPending(row.original.id)}
              onClick={() => {
                void runForRow(row.original.id, archive);
              }}
            >
              Archive
            </MenuItem>
          ) : (
            <MenuItem
              disabled={isRowPending(row.original.id)}
              onClick={() => {
                void runForRow(row.original.id, unarchive);
              }}
            >
              Unarchive
            </MenuItem>
          )}
          <MenuItem
            onClick={() => {
              deleteActivityDialogHandle.openWithPayload(row.original.id);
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

  return (
    <table.AppTable>
      <table.Content
        label="Activities"
        columns={`repeat(${columns.length - 1}, 1fr) auto`}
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
                <Link
                  from="/$workspaceSlug"
                  to="/$workspaceSlug/activities/$activityId"
                  params={{ activityId: row.original.id }}
                />
              }
            />
          )}
        </table.Body>
      </table.Content>
    </table.AppTable>
  );
}
