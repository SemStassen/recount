import { assignableWorkspaceRoles } from "@recount/domain/workspace-member";
import type { WorkspaceRole } from "@recount/kernel";
import type { ActiveWorkspaceMemberView } from "@recount/protocol/rpc";
import {
  MenuRadioGroup,
  MenuRadioItem,
  MenuSubmenu,
  MenuSubmenuContent,
  MenuSubmenuTrigger,
} from "@recount/ui/menu";
import { useTransition } from "react";

import { changeWorkspaceMemberRoleMutation } from "#atoms/workspace-member.ts";
import { ActionMenuItems } from "#components/action-menu.tsx";
import { RowMenu } from "#components/row-menu.tsx";
import { useActionViewer } from "#hooks/use-action-viewer.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useIsAnyActionPending } from "#hooks/use-is-action-pending.ts";
import { useRunWorkspaceEffect } from "#hooks/use-run-workspace-effect.ts";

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
  const runWorkspaceEffect = useRunWorkspaceEffect();

  const isActionPending = useIsAnyActionPending(
    activeMemberActions,
    workspaceMember
  );

  const [isChangingRole, startTransition] = useTransition();

  const assignableRoles = assignableWorkspaceRoles(
    viewer.self,
    workspaceMember
  );

  const handleChangeRole = (role: WorkspaceRole) => {
    if (role === workspaceMember.role) {
      return;
    }

    startTransition(async () => {
      const exit = await runWorkspaceEffect(
        changeWorkspaceMemberRoleMutation({
          workspaceMemberId: workspaceMember.id,
          role,
        })
      );

      exitToast(exit, {
        failure: "Couldn't change role",
        errorMessages: {
          "rpc/LastWorkspaceOwnerError":
            "A workspace needs an owner. Make someone else an owner first.",
          "rpc/WorkspaceMemberNotFoundError":
            "This member no longer has access.",
        },
      });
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
    <RowMenu
      label={`Member actions for ${workspaceMember.username}`}
      isPending={isActionPending || isChangingRole}
    >
      {canChangeRole && (
        <MenuSubmenu>
          <MenuSubmenuTrigger>Change role</MenuSubmenuTrigger>
          <MenuSubmenuContent>
            <MenuRadioGroup
              value={workspaceMember.role}
              onValueChange={(value: WorkspaceRole) => {
                handleChangeRole(value);
              }}
            >
              {assignableRoles.map((assignableRole) => (
                <MenuRadioItem
                  key={assignableRole}
                  value={assignableRole}
                  closeOnClick={true}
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
