import { assignableWorkspaceRoles } from "@recount/domain/workspace-member";
import type { WorkspaceRole } from "@recount/kernel";
import {
  MenuRadioGroup,
  MenuRadioItem,
  MenuSubmenu,
  MenuSubmenuContent,
  MenuSubmenuTrigger,
} from "@recount/ui/menu";

import { changeWorkspaceMemberRoleMutation } from "#atoms/workspace-member.ts";
import type { ActiveWorkspaceMemberView } from "#atoms/workspace-member.ts";
import { ActionMenuItems } from "#components/action-menu.tsx";
import { RowMenu } from "#components/row-menu.tsx";
import { useActionViewer } from "#hooks/use-action-viewer.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSet } from "#hooks/use-workspace-atom.ts";

import { activeMemberActions } from "./member-actions.ts";
import { workspaceRoleLabels } from "./workspace-role-labels.ts";

interface ActiveWorkspaceMemberMenuProps {
  workspaceMember: ActiveWorkspaceMemberView;
}

export function ActiveWorkspaceMemberMenu({
  workspaceMember,
}: ActiveWorkspaceMemberMenuProps) {
  const viewer = useActionViewer();
  const exitToast = useExitToast();

  const assignableRoles = assignableWorkspaceRoles(
    viewer.self,
    workspaceMember
  );

  const changeRole = useWorkspaceAtomSet(changeWorkspaceMemberRoleMutation, {
    mode: "promiseExit",
  });

  const handleChangeRole = async (role: WorkspaceRole) => {
    if (role === workspaceMember.role) {
      return;
    }

    const exit = await changeRole({
      workspaceMemberId: workspaceMember.id,
      role,
    });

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

  const canChangeRole = assignableRoles.some(
    (role) => role !== workspaceMember.role
  );

  if (
    !canChangeRole &&
    !activeMemberActions.some((action) =>
      action.isAvailable(workspaceMember, viewer)
    )
  ) {
    return null;
  }

  return (
    <RowMenu label={`Member actions for ${workspaceMember.username}`}>
      {canChangeRole && (
        <MenuSubmenu>
          <MenuSubmenuTrigger>Change role</MenuSubmenuTrigger>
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
                  closeOnClick
                >
                  {workspaceRoleLabels[assignableRole]}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuSubmenuContent>
        </MenuSubmenu>
      )}
      <ActionMenuItems
        actions={activeMemberActions}
        subject={workspaceMember}
      />
    </RowMenu>
  );
}
