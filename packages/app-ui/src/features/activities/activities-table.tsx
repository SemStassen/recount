import type { Activity } from "@recount/domain/activity";
import { Link } from "@tanstack/react-router";
import type { Array } from "effect";

import { ActionMenu } from "#components/action-menu.tsx";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";

import { activityActions } from "./activity-actions.ts";

const columnHelper = createAppColumnHelper<Activity>();

interface ActivitiesTableProps {
  activities: Array.NonEmptyReadonlyArray<Activity>;
}

export function ActivitiesTable({ activities }: ActivitiesTableProps) {
  const columns = columnHelper.columns([
    columnHelper.accessor("name", {
      header: "Activity",
      sortFn: "text",
    }),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <ActionMenu
          label={`Actions for ${row.original.name}`}
          actions={activityActions}
          subject={row.original}
        />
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
