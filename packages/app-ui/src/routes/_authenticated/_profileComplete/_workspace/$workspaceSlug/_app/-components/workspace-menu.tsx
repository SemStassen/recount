import { Button } from "@recount/ui/button";
import {
  Menu,
  MenuContent,
  MenuLinkItem,
  MenuSeparator,
  MenuSubmenu,
  MenuSubmenuContent,
  MenuSubmenuTrigger,
  MenuTrigger,
} from "@recount/ui/menu";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";

import { ActionMenuItems } from "#action/action-menu.tsx";
import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { ShortcutKeys } from "#components/shortcut-keys.tsx";
import { signOutSessionAction } from "#features/auth/sign-out-session-action.ts";
import { contactSupportAction } from "#features/support/contact-support-action.ts";
import { createWorkspaceAction } from "#features/workspace/workspace-actions.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { hotkeys } from "#lib/hotkeys.ts";

const createWorkspaceMenuActions = [createWorkspaceAction];
const contactSupportMenuActions = [contactSupportAction];
const signOutMenuActions = [signOutSessionAction];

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
          <MenuSubmenuTrigger>
            Switch workspace
            <ShortcutKeys
              hotkey={hotkeys.switchWorkspace}
              variant="ghost"
              xstyle={styles.shortcut}
            />
          </MenuSubmenuTrigger>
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
            <ActionMenuItems
              actions={createWorkspaceMenuActions}
              subject={undefined}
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
        <ActionMenuItems
          actions={contactSupportMenuActions}
          subject={undefined}
        />
        <MenuSeparator />
        <ActionMenuItems actions={signOutMenuActions} subject={undefined} />
      </MenuContent>
    </Menu>
  );
}

const styles = stylex.create({
  trigger: {
    alignSelf: "start",
  },
  shortcut: {
    marginInlineStart: "auto",
  },
});
