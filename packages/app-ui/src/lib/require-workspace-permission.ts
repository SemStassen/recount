import { hasPermission } from "@recount/kernel";
import type { WorkspaceId, WorkspacePermission } from "@recount/kernel";
import { notFound } from "@tanstack/react-router";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { appRuntime } from "#runtime/runtime.ts";

/**
 * Single source of truth for permissions required to enter protected Workspace routes.
 * Shared by route `beforeLoad` guards, navigation sidebars, and command-menu navigation.
 */
export const workspaceRoutePermissions = {
  "/$workspaceSlug/projects": "project:write",
  "/$workspaceSlug/clients": "client:write",
  "/$workspaceSlug/activities": "activity:write",
  "/$workspaceSlug/spend": "spend:read",
  "/$workspaceSlug/settings/workspace": "workspace:write",
  "/$workspaceSlug/settings/members": "workspace-member:write",
  "/$workspaceSlug/settings/billing": "billing:read",
  "/$workspaceSlug/settings/integrations": "integration:read",
  "/$workspaceSlug/settings/imports": "import:read",
} as const satisfies Record<string, WorkspacePermission>;

type ProtectedWorkspaceRoute = keyof typeof workspaceRoutePermissions;

/**
 * A route guard for pages that need a permission: it renders not found for everyone else.
 * Components use `useHasWorkspacePermission` with `workspaceRoutePermissions`.
 */
export const requireWorkspacePermission =
  (route: ProtectedWorkspaceRoute) =>
  async ({
    context: { workspaceId },
  }: {
    readonly context: { readonly workspaceId: WorkspaceId };
  }) => {
    const { role } = await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getSelfWorkspaceMemberQuery(workspaceId),
        { suspendOnWaiting: true }
      )
    );

    if (!hasPermission(role, workspaceRoutePermissions[route])) {
      throw notFound();
    }
  };
