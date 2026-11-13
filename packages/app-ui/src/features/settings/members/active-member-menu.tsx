import type { WorkspaceMemberId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";

import { leaveWorkspaceDialogHandle } from "./leave-workspace-dialog.tsx";
import { removeMemberDialogHandle } from "./remove-member-dialog.tsx";

interface ActiveMemberMenuProps {
  workspaceMemberId: WorkspaceMemberId;
  username: string;
  isSelf: boolean;
}

export function ActiveMemberMenu({
  workspaceMemberId,
  username,
  isSelf,
}: ActiveMemberMenuProps) {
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
