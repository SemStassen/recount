import type { Activity } from "@recount/domain/activity";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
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
              handleOpenDeleteActivityDialog(row.original.id);
            }}
          >
            Delete
          </MenuItem>
        </MenuContent>
      </Menu>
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
      <table.Content label="Activities">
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
