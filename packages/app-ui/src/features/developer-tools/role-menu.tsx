import { useAtom } from "@effect/atom-react";
import { WorkspaceRole } from "@recount/kernel";
import type { WorkspaceRole as WorkspaceRoleType } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import {
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@recount/ui/menu";
import { StatusDot } from "@recount/ui/status-dot";

import { workspaceRoleOverrideAtom } from "#atoms/workspace-members.ts";

export function RoleMenu() {
  const [roleOverride, setRoleOverride] = useAtom(workspaceRoleOverrideAtom);

  return (
    <Menu>
      <MenuTrigger
        render={({ children, ...props }) => (
          <Button variant="ghost" size="sm" {...props}>
            <StatusDot state={roleOverride === null ? "success" : "warning"} />
            Role: {roleOverride ?? "real"}
            {children}
          </Button>
        )}
      />
      <MenuContent side="top">
        <MenuRadioGroup
          value={roleOverride ?? "real"}
          onValueChange={(value: WorkspaceRoleType | "real") => {
            setRoleOverride(value === "real" ? null : value);
          }}
        >
          <MenuRadioItem value="real">Real role</MenuRadioItem>
          {WorkspaceRole.literals.map((role) => (
            <MenuRadioItem key={role} value={role}>
              {role}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
