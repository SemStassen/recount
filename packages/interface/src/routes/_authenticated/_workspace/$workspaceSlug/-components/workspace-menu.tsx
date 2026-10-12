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
import { Effect } from "effect";

import { BetterAuthClient } from "#lib/services/better-auth.ts";
import { appRuntime } from "#lib/services/runtime.ts";

const routeApi = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

const handleLogOut = async () => {
  await appRuntime.runPromise(
    Effect.gen(function* () {
      const auth = yield* BetterAuthClient;

      yield* auth.use(async (client) => await client.signOut());
    })
  );
};

export function WorkspaceMenu() {
  const { workspace, workspaces } = routeApi.useRouteContext();

  return (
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
              render={<Link to="/create-workspace">Create a workspace...</Link>}
            />
          </MenuSubmenuContent>
        </MenuSubmenu>
        <MenuItem onClick={handleLogOut}>Log out</MenuItem>
      </MenuContent>
    </Menu>
  );
}
