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
import { getRouteApi, Link } from "@tanstack/react-router";

import { listWorkspacesQuery } from "#atoms/workspaces.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { supportDialogHandle } from "#features/support/support-dialog.tsx";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { useSignOut } from "#hooks/use-sign-out.ts";

const routeApi = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

export function WorkspaceMenu() {
  const { workspace } = routeApi.useRouteContext();
  const workspaces = useQuerySuspense(listWorkspacesQuery);
  const signOut = useSignOut();

  return (
    <Menu>
      <MenuTrigger
        render={({ children, ...props }) => (
          <Button variant="ghost" xstyle={styles.trigger} {...props}>
            <AppAvatar
              imageUrl={workspace.logoUrl}
              name={workspace.name}
              shape="square"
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
        <MenuItem
          onClick={() => {
            void signOut();
          }}
        >
          Log out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

const styles = stylex.create({
  trigger: {
    alignSelf: "start",
  },
});
