import { assignableWorkspaceRoles } from "@recount/domain/workspace-member";
import type { WorkspaceRole } from "@recount/kernel";
import {
  MenuRadioGroup,
  MenuRadioItem,
  MenuSubmenu,
  MenuSubmenuContent,
  MenuSubmenuTrigger,
} from "@recount/ui/menu";

import {
  changeWorkspaceMemberRoleMutation,
  getSelfWorkspaceMemberQuery,
} from "#atoms/workspace-members.ts";
import type { ActiveWorkspaceMemberView } from "#atoms/workspace-members.ts";
import { ActionMenu } from "#components/action-menu.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomSuspense,
} from "#hooks/workspace-atoms.ts";

import { activeMemberActions } from "./member-actions.ts";
import { workspaceRoleLabels } from "./workspace-role-labels.ts";

interface ActiveMemberMenuProps {
  workspaceMember: ActiveWorkspaceMemberView;
}

export function ActiveMemberMenu({ workspaceMember }: ActiveMemberMenuProps) {
  const selfWorkspaceMember = useWorkspaceAtomSuspense(
    getSelfWorkspaceMemberQuery
  );

  const assignableRoles = assignableWorkspaceRoles(
    selfWorkspaceMember,
    workspaceMember
  );

  const exitToast = useExitToast();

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

  let roleSubmenu: React.ReactElement | null = null;

  if (assignableRoles.some((role) => role !== workspaceMember.role)) {
    roleSubmenu = (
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
    );
  }

  return (
    <ActionMenu
      label={`Member actions for ${workspaceMember.username}`}
      actions={activeMemberActions}
      subject={workspaceMember}
    >
      {roleSubmenu}
    </ActionMenu>
  );
}
