import { hasPermission } from "@recount/kernel";
import type { WorkspaceId, WorkspacePermission } from "@recount/kernel";
import { notFound } from "@tanstack/react-router";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { appRuntime } from "#runtime/runtime.ts";

/**
 * The permission each protected Workspace page needs.
 * Route guards, the sidebars and the command menu all read it.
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
