import {
  assignableWorkspaceRoles,
  canSuspendWorkspaceMember,
} from "@recount/domain/workspace-member";
import type { WorkspaceRole } from "@recount/kernel";
import type { ActiveWorkspaceMemberView } from "@recount/protocol/rpc/workspace-member";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSubmenu,
  MenuSubmenuContent,
  MenuSubmenuTrigger,
  MenuTrigger,
} from "@recount/ui/menu";

import {
  changeWorkspaceMemberRoleMutation,
  getSelfWorkspaceMemberQuery,
} from "#atoms/workspace-member.ts";
import { leaveWorkspaceDialogHandle } from "#features/settings/leave-workspace-dialog.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import {
  useWorkspaceAtom,
  useWorkspaceAtomSuspense,
} from "#hooks/use-workspace-atom.ts";

import { suspendWorkspaceMemberDialogHandle } from "./suspend-workspace-member-dialog.tsx";
import { workspaceRoleLabels } from "./workspace-role-labels.ts";

interface ActiveWorkspaceMemberMenuProps {
  workspaceMember: ActiveWorkspaceMemberView;
}

export function ActiveWorkspaceMemberMenu({
  workspaceMember,
}: ActiveWorkspaceMemberMenuProps) {
  const selfWorkspaceMember = useWorkspaceAtomSuspense(
    getSelfWorkspaceMemberQuery
  );

  const isSelf = workspaceMember.id === selfWorkspaceMember.id;

  const assignableRoles = assignableWorkspaceRoles(
    selfWorkspaceMember,
    workspaceMember
  );

  const exitToast = useExitToast();

  const [changeRoleResult, changeRole] = useWorkspaceAtom(
    changeWorkspaceMemberRoleMutation,
    {
      mode: "promiseExit",
    }
  );

  const isPending = changeRoleResult.waiting;

  const handleChangeRole = async (role: WorkspaceRole) => {
    if (isPending || role === workspaceMember.role) {
      return;
    }

    const exit = await changeRole({
      workspaceMemberId: workspaceMember.id,
      role,
    });

    exitToast(exit, {
      failure: "Couldn't change role",
      errorMessages: {
        "workspace-member/LastWorkspaceOwnerError":
          "A workspace needs an owner. Make someone else an owner first.",
        "workspace-member/WorkspaceMemberNotFoundError":
          "This member no longer has access.",
      },
    });
  };

  if (
    !isSelf &&
    !canSuspendWorkspaceMember(selfWorkspaceMember, workspaceMember)
  ) {
    return null;
  }

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Member actions for ${workspaceMember.username}`}
          >
            <Icons.DotsVertical aria-hidden="true" />
          </Button>
        }
      />
      <MenuContent align="end">
        {assignableRoles.some((role) => role !== workspaceMember.role) ? (
          <MenuSubmenu>
            <MenuSubmenuTrigger disabled={isPending}>
              Change role
            </MenuSubmenuTrigger>
            <MenuSubmenuContent>
              <MenuRadioGroup
                value={workspaceMember.role}
                onValueChange={(value: WorkspaceRole) => {
                  void handleChangeRole(value);
                }}
              >
                {assignableRoles.map((assignableRole) => (
                  <MenuRadioItem
                    key={assignableRole}
                    value={assignableRole}
                    disabled={isPending}
                    closeOnClick
                  >
                    {workspaceRoleLabels[assignableRole]}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuSubmenuContent>
          </MenuSubmenu>
        ) : null}
        {isSelf ? (
          <MenuItem
            onClick={() => {
              leaveWorkspaceDialogHandle.open(null);
            }}
          >
            Leave workspace
          </MenuItem>
        ) : (
          <MenuItem
            onClick={() => {
              suspendWorkspaceMemberDialogHandle.openWithPayload({
                workspaceMemberId: workspaceMember.id,
                username: workspaceMember.username,
              });
            }}
          >
            Suspend member
          </MenuItem>
        )}
      </MenuContent>
    </Menu>
  );
}
