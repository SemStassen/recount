import { Button } from "@recount/ui/button";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLinkItem,
  MenuSeparator,
  MenuSubmenu,
  MenuSubmenuContent,
  MenuSubmenuTrigger,
  MenuTrigger,
} from "@recount/ui/menu";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";

import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { ActionMenuItems } from "#components/action-menu.tsx";
import { AppAvatar } from "#components/app-avatar.tsx";
import { endSessionAction } from "#features/auth/end-session-action.ts";
import { supportDialogHandle } from "#features/support/support-dialog.tsx";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";

export function WorkspaceMenu() {
  const workspace = useWorkspace();
  const workspaces = useQuerySuspense(listWorkspacesQuery);

  return (
    <Menu>
      <MenuTrigger
        render={({ children, ...props }) => (
          <Button variant="ghost" xstyle={styles.trigger} {...props}>
            <AppAvatar
              imageUrl={workspace.logoUrl}
              name={workspace.name}
              shape="square"
              size="sm"
            />
            {workspace.name}
            {children}
          </Button>
        )}
      />
      <MenuContent>
        <MenuSubmenu>
          <MenuSubmenuTrigger>Switch workspace</MenuSubmenuTrigger>
          <MenuSubmenuContent>
            {workspaces.map((w) => (
              <MenuLinkItem
                key={w.id}
                render={
                  <Link
                    to="/$workspaceSlug"
                    params={{
                      workspaceSlug: w.slug,
                    }}
                  >
                    <AppAvatar
                      imageUrl={w.logoUrl}
                      name={w.name}
                      shape="square"
                      size="sm"
                    />
                    {w.name}
                  </Link>
                }
              />
            ))}
            <MenuSeparator />
            <MenuLinkItem
              render={<Link to="/create-workspace">Create a workspace...</Link>}
            />
          </MenuSubmenuContent>
        </MenuSubmenu>
        <MenuLinkItem
          render={
            <Link from="/$workspaceSlug" to="/$workspaceSlug/settings">
              Settings
            </Link>
          }
        />
        <MenuItem
          onClick={() => {
            supportDialogHandle.open(null);
          }}
        >
          Contact us
        </MenuItem>
        <MenuSeparator />
        <ActionMenuItems actions={[endSessionAction]} subject={undefined} />
      </MenuContent>
    </Menu>
  );
}

const styles = stylex.create({
  trigger: {
    alignSelf: "start",
  },
});
