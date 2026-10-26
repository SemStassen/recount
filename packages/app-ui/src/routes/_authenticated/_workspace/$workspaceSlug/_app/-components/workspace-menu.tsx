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
import { getRouteApi, Link } from "@tanstack/react-router";

import {
  ContactDialog,
  contactDialogHandle,
} from "#features/contact/contact-dialog.tsx";
import { useSignOut } from "#hooks/use-sign-out.ts";

const routeApi = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

export function WorkspaceMenu() {
  const { workspace, workspaces } = routeApi.useRouteContext();
  const signOut = useSignOut();

  return (
    <>
      <Menu>
        <MenuTrigger
          render={({ children, ...props }) => (
            <Button variant="ghost" {...props}>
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
                      {w.name}
                    </Link>
                  }
                />
              ))}
              <MenuSeparator />
              <MenuLinkItem
                render={
                  <Link to="/create-workspace">Create a workspace...</Link>
                }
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
              contactDialogHandle.open(null);
            }}
          >
            Contact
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
      <ContactDialog />
    </>
  );
}
