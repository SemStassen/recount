import type { WorkspaceMemberId, WorkspaceRole } from "@recount/kernel";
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

import { changeWorkspaceMemberRoleMutation } from "#atoms/workspace-members.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";

import { leaveWorkspaceDialogHandle } from "./leave-workspace-dialog.tsx";
import { removeMemberDialogHandle } from "./remove-member-dialog.tsx";
import { workspaceRoleLabels } from "./workspace-role-labels.ts";

interface ActiveMemberMenuProps {
  workspaceMemberId: WorkspaceMemberId;
  username: string;
  role: WorkspaceRole;
  assignableRoles: ReadonlyArray<WorkspaceRole>;
  isSelf: boolean;
}

export function ActiveMemberMenu({
  workspaceMemberId,
  username,
  role,
  assignableRoles,
  isSelf,
}: ActiveMemberMenuProps) {
  const exitToast = useExitToast();

  const changeRole = useWorkspaceAtomSet(changeWorkspaceMemberRoleMutation, {
    mode: "promiseExit",
  });

  const handleChangeRole = async (newRole: WorkspaceRole) => {
    const exit = await changeRole({ workspaceMemberId, role: newRole });

    exitToast(exit, {
      failure: "Couldn't change role",
      errorMessages: {
        "rpc/v1/LastWorkspaceOwnerError":
          "A workspace needs an owner. Make someone else an owner first.",
        "rpc/v1/WorkspaceMemberNotFoundError":
          "This member no longer has access.",
      },
    });
  };

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Member actions for ${username}`}
          >
            <Icons.DotsVertical aria-hidden="true" />
          </Button>
        }
      />
      <MenuContent align="end">
        {assignableRoles.length > 0 ? (
          <MenuSubmenu>
            <MenuSubmenuTrigger>Change role</MenuSubmenuTrigger>
            <MenuSubmenuContent>
              <MenuRadioGroup
                value={role}
                onValueChange={(value: WorkspaceRole) => {
                  void handleChangeRole(value);
                }}
              >
                {assignableRoles.map((assignableRole) => (
                  <MenuRadioItem
                    key={assignableRole}
                    value={assignableRole}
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
              removeMemberDialogHandle.openWithPayload({
                workspaceMemberId,
                username,
              });
            }}
          >
            Remove from workspace
          </MenuItem>
        )}
      </MenuContent>
    </Menu>
  );
}
