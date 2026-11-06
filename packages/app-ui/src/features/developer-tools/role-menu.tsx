import { useAtom } from "@effect/atom-react";
import { WorkspaceRole } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import {
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@recount/ui/menu";
import { StatusDot } from "@recount/ui/status-dot";
import { useRouter } from "@tanstack/react-router";

import { developerRoleOverrideAtom } from "#atoms/workspace-members.ts";

export function RoleMenu() {
  const [roleOverride, setRoleOverride] = useAtom(developerRoleOverrideAtom);
  const router = useRouter();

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
          onValueChange={(value: WorkspaceRole | "real") => {
            setRoleOverride(value === "real" ? null : value);
            // Route guards read the role in beforeLoad, so the current page must load again.
            void router.invalidate();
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
