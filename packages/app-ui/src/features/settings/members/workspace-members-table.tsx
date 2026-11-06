import { Badge } from "@recount/ui/badge";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { getRouteApi } from "@tanstack/react-router";
import { DateTime } from "effect";
import { useMemo } from "react";
import type { Dispatch, SetStateAction } from "react";

import type { WorkspaceInvitationView } from "#atoms/workspace-invitations.ts";
import type { WorkspaceMemberView } from "#atoms/workspace-members.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";

import { WorkspaceInvitationMenu } from "./workspace-invitation-menu.tsx";

type WorkspaceMemberRow = WorkspaceMemberView | WorkspaceInvitationView;

const columnHelper = createAppColumnHelper<WorkspaceMemberRow>();

const styles = stylex.create({
  nameCell: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
});

const authenticatedRoute = getRouteApi("/_authenticated");

interface WorkspaceMembersTableProps {
  members: ReadonlyArray<WorkspaceMemberView>;
  invitations: ReadonlyArray<WorkspaceInvitationView>;
  search: string;
  onSearchChange: Dispatch<SetStateAction<string>>;
}

export function WorkspaceMembersTable({
  members,
  invitations,
  search,
  onSearchChange,
}: WorkspaceMembersTableProps) {
  const userId = authenticatedRoute.useRouteContext({
    select: ({ auth }) => auth.user.id,
  });

  const columns = columnHelper.columns([
    columnHelper.accessor(
      (row) => ("username" in row ? row.username : row.email),
      {
        id: "name",
        header: "Name",
        sortFn: "text",
        cell: ({ getValue, row }) => (
          <div {...stylex.props(styles.nameCell)}>
            <AppAvatar
              imageUrl={
                "avatarUrl" in row.original ? row.original.avatarUrl : null
              }
              name={getValue()}
            />
            {getValue()}
            {"userId" in row.original && row.original.userId === userId ? (
              <Badge>me</Badge>
            ) : null}
          </div>
        ),
      }
    ),
    columnHelper.accessor((row) => ("role" in row ? row.role : undefined), {
      id: "role",
      header: "Role",
      sortFn: "text",
      cell: ({ getValue }) => {
        const role = getValue();

        return role === undefined
          ? "—"
          : {
              owner: "Owner",
              admin: "Admin",
              member: "Member",
            }[role];
      },
    }),
    columnHelper.accessor((row) => row.createdAt.epochMilliseconds, {
      id: "date",
      header: "Joined",
      enableGlobalFilter: false,
      cell: ({ row }) => {
        const date = row.original.createdAt;

        return (
          <time dateTime={DateTime.formatIso(date)}>
            {DateTime.formatLocal(date, { dateStyle: "medium" })}
          </time>
        );
      },
    }),
    columnHelper.display({
      id: "actions",
      header: "",
      cell: ({ row }) =>
        "email" in row.original ? (
          <WorkspaceInvitationMenu invitation={row.original} />
        ) : null,
    }),
  ]);

  const data = useMemo<ReadonlyArray<WorkspaceMemberRow>>(
    () => [...members, ...invitations],
    [members, invitations]
  );

  const table = useAppTable(
    {
      columns,
      data,
      state: { globalFilter: search },
      onGlobalFilterChange: onSearchChange,
      globalFilterFn: "includesString",
      getColumnCanGlobalFilter: (column) =>
        column.id === "name" || column.id === "role",
      getRowId: (row) =>
        `${"username" in row ? "member" : "invitation"}:${row.id}`,
    },
    () => null
  );

  return (
    <table.AppTable>
      <table.Subscribe source={table.atoms.globalFilter}>
        {() =>
          table.getRowModel().rows.length === 0 ? (
            <AppEmptyState title="No matching members" />
          ) : (
            <table.Content
              label="Workspace members"
              columns="minmax(0, 1fr) auto auto auto"
            >
              <table.Header />
              <table.Body
                rows={() => table.getRowModel().rows}
                groups={["Active", "Invited"]}
                groupBy={(row) => ("username" in row ? "Active" : "Invited")}
              >
                {(row) => <table.Row key={row.id} row={row} />}
              </table.Body>
            </table.Content>
          )
        }
      </table.Subscribe>
    </table.AppTable>
  );
}
