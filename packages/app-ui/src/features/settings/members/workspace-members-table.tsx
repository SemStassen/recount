import { useAtomValue } from "@effect/atom-react";
import { workspaceInvitationStatusAt } from "@recount/domain/workspace-invitation";
import { assignableWorkspaceRoles } from "@recount/domain/workspace-member";
import type { WorkspaceRole } from "@recount/kernel";
import type { WorkspaceInvitationView } from "@recount/protocol/rpc/workspace-invitation-management";
import { WorkspaceMemberView } from "@recount/protocol/rpc/workspace-member";
import type {
  ActiveWorkspaceMemberView,
  InactiveWorkspaceMemberView,
} from "@recount/protocol/rpc/workspace-member";
import { Badge } from "@recount/ui/badge";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSubmenu,
  MenuSubmenuContent,
  MenuSubmenuTrigger,
  MenuTrigger,
} from "@recount/ui/menu";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { useMemo } from "react";
import type { Dispatch, SetStateAction } from "react";

import { ActionMenu, ActionMenuItems } from "#action/action-menu.tsx";
import { useActionRunner } from "#action/action-runner.tsx";
import { isAnyActionPendingAtom } from "#action/action-runs.ts";
import { bindAction } from "#action/action.ts";
import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { leaveWorkspaceAction } from "#features/settings/workspace/leave-workspace-action.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";

import { workspaceInvitationActions } from "./workspace-invitation-actions.ts";
import {
  changeRoleWorkspaceMemberAction,
  inviteWorkspaceMemberAction,
  suspendWorkspaceMemberAction,
} from "./workspace-member-actions.ts";
import { workspaceRoleLabels } from "./workspace-role-labels.ts";

type WorkspaceMemberRow =
  | ({ readonly kind: "active" } & ActiveWorkspaceMemberView)
  | ({ readonly kind: "inactive" } & InactiveWorkspaceMemberView)
  | ({
      readonly kind: "invitation";
      /** The username of the Inactive Workspace Member that accepting claims. */
      readonly joinsAs: string | undefined;
    } & WorkspaceInvitationView);

const columnHelper = createAppColumnHelper<WorkspaceMemberRow>();

const styles = stylex.create({
  nameCell: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
});

const activeWorkspaceMemberMenuActions = [suspendWorkspaceMemberAction];
const leaveWorkspaceMenuActions = [leaveWorkspaceAction];

interface ActiveMemberMenuProps {
  readonly workspaceMember: ActiveWorkspaceMemberView;
  readonly selfWorkspaceMember: ActiveWorkspaceMemberView;
}

function ActiveMemberMenu({
  workspaceMember,
  selfWorkspaceMember,
}: ActiveMemberMenuProps) {
  const actionRunner = useActionRunner();
  const workspace = useWorkspace();
  const isSelf = workspaceMember.id === selfWorkspaceMember.id;

  const isPending = useAtomValue(
    isAnyActionPendingAtom([
      changeRoleWorkspaceMemberAction.runKey({
        workspaceMember,
        role: workspaceMember.role,
      }),
      suspendWorkspaceMemberAction.runKey(workspaceMember),
      ...(isSelf ? [leaveWorkspaceAction.runKey(workspace)] : []),
    ])
  );

  const assignableRoles = assignableWorkspaceRoles(
    selfWorkspaceMember,
    workspaceMember
  );

  const canChangeRole = assignableRoles.some((role) =>
    actionRunner.isAvailable(changeRoleWorkspaceMemberAction, {
      workspaceMember,
      role,
    })
  );

  const hasAvailableAction =
    isSelf ||
    canChangeRole ||
    actionRunner.isAvailable(suspendWorkspaceMemberAction, workspaceMember);

  if (!hasAvailableAction) {
    return null;
  }

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Member actions for ${workspaceMember.username}`}
            aria-busy={isPending}
          >
            <Icons.DotsVertical aria-hidden="true" />
          </Button>
        }
      />
      <MenuContent align="end">
        {canChangeRole ? (
          <MenuSubmenu>
            <MenuSubmenuTrigger>Change role</MenuSubmenuTrigger>
            <MenuSubmenuContent>
              <MenuRadioGroup
                value={workspaceMember.role}
                onValueChange={(role: WorkspaceRole) => {
                  actionRunner.run(changeRoleWorkspaceMemberAction, {
                    workspaceMember,
                    role,
                  });
                }}
              >
                {assignableRoles.map((role) => (
                  <MenuRadioItem key={role} value={role} closeOnClick={true}>
                    {workspaceRoleLabels[role]}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuSubmenuContent>
          </MenuSubmenu>
        ) : null}
        {isSelf ? (
          <ActionMenuItems
            actions={leaveWorkspaceMenuActions}
            subject={workspace}
          />
        ) : null}
        <ActionMenuItems
          actions={activeWorkspaceMemberMenuActions}
          subject={workspaceMember}
        />
      </MenuContent>
    </Menu>
  );
}

interface WorkspaceMembersTableProps {
  workspaceMembers: ReadonlyArray<WorkspaceMemberView>;
  invitations: ReadonlyArray<WorkspaceInvitationView>;
  search: string;
  onSearchChange: Dispatch<SetStateAction<string>>;
}

export function WorkspaceMembersTable({
  workspaceMembers,
  invitations,
  search,
  onSearchChange,
}: WorkspaceMembersTableProps) {
  const now = useAtomValue(nowUtcMinuteAtom);

  const selfWorkspaceMember = useWorkspaceQuerySuspense(
    getSelfWorkspaceMemberQuery
  );

  const columns = columnHelper.columns([
    columnHelper.accessor(
      (row) => (row.kind === "invitation" ? row.email : row.username),
      {
        id: "name",
        header: "Name",
        sortFn: "text",
        cell: ({ getValue, row }) => (
          <div {...stylex.props(styles.nameCell)}>
            <AppAvatar
              imageUrl={
                row.original.kind === "invitation"
                  ? null
                  : row.original.avatarUrl
              }
              name={getValue()}
              size="sm"
            />
            {getValue()}
            {row.original.kind === "active" &&
            row.original.id === selfWorkspaceMember.id ? (
              <Badge variant="primary">me</Badge>
            ) : null}
            {row.original.kind === "inactive" ? (
              <Badge>
                {row.original.userId === null ? "imported" : "suspended"}
              </Badge>
            ) : null}
            {row.original.kind === "invitation" &&
            workspaceInvitationStatusAt(row.original, now) === "expired" ? (
              <Badge>expired</Badge>
            ) : null}
            {row.original.kind === "invitation" &&
            row.original.joinsAs != null ? (
              <Badge>joins as {row.original.joinsAs}</Badge>
            ) : null}
          </div>
        ),
      }
    ),
    columnHelper.accessor(
      (row) => (row.kind === "active" ? row.role : undefined),
      {
        id: "role",
        header: "Role",
        sortFn: "text",
        cell: ({ getValue }) => {
          const role = getValue();

          return role === undefined ? "—" : workspaceRoleLabels[role];
        },
      }
    ),
    columnHelper.accessor((row) => row.createdAt.epochMilliseconds, {
      id: "date",
      header: "Joined",
      enableGlobalFilter: false,
      cell: ({ row }) => {
        if (row.original.kind === "inactive" && row.original.userId === null) {
          return "—";
        }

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
      cell: ({ row }) => {
        if (row.original.kind === "invitation") {
          return (
            <ActionMenu
              label={`Invitation actions for ${row.original.email}`}
              actions={workspaceInvitationActions}
              subject={row.original}
            />
          );
        }

        if (row.original.kind === "active") {
          return (
            <ActiveMemberMenu
              workspaceMember={row.original}
              selfWorkspaceMember={selfWorkspaceMember}
            />
          );
        }

        const workspaceMember = row.original;

        return (
          <ActionMenu
            label={`Member actions for ${workspaceMember.username}`}
            actions={workspaceMember.emails.map((email) =>
              bindAction(inviteWorkspaceMemberAction, {
                workspaceMember,
                email,
              })
            )}
            subject={undefined}
          />
        );
      },
    }),
  ]);

  const data = useMemo<ReadonlyArray<WorkspaceMemberRow>>(
    () => [
      ...workspaceMembers.map(
        WorkspaceMemberView.match({
          active: (workspaceMember) => ({
            kind: "active" as const,
            ...workspaceMember,
          }),
          inactive: (workspaceMember) => ({
            kind: "inactive" as const,
            ...workspaceMember,
          }),
        })
      ),
      ...invitations.map((invitation) => ({
        kind: "invitation" as const,
        joinsAs: workspaceMembers.find(
          ({ id }) => id === invitation.inactiveWorkspaceMemberId
        )?.username,
        ...invitation,
      })),
    ],
    [workspaceMembers, invitations]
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
      getRowId: (row) => `${row.kind}:${row.id}`,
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
                groups={["Active", "Invited", "Inactive"]}
                groupBy={(row) => {
                  if (row.kind === "invitation") {
                    return "Invited";
                  }

                  return row.kind === "active" ? "Active" : "Inactive";
                }}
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
