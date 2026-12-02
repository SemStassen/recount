import { hasPermission } from "@recount/kernel";
import type { WorkspaceId, WorkspacePermission } from "@recount/kernel";
import { notFound } from "@tanstack/react-router";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const workspacePagePermissions = {
  projects: "manageProjects",
  clients: "manageClients",
  activities: "manageActivities",
  spend: "manageBilling",
} as const satisfies Record<string, WorkspacePermission>;

/**
 * A route guard for pages that need a permission: it renders not found for everyone else.
 */
export const requireWorkspacePermission =
  (permission: WorkspacePermission) =>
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

    if (!hasPermission(role, permission)) {
      throw notFound();
    }
  };
