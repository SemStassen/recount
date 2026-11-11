import type { WorkspaceMemberId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";

import { removeMemberDialogHandle } from "./remove-member-dialog.tsx";

interface ActiveMemberMenuProps {
  workspaceMemberId: WorkspaceMemberId;
  username: string;
}

export function ActiveMemberMenu({
  workspaceMemberId,
  username,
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
        <MenuItem
          onClick={() => {
            removeMemberDialogHandle.openWithPayload({
              workspaceMemberId,
              username,
              isSelf: false,
            });
          }}
        >
          Remove from workspace
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
