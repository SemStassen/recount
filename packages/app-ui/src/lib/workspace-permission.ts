import { hasPermission } from "@recount/kernel";
import type { WorkspaceId, WorkspacePermission } from "@recount/kernel";
import { redirect } from "@tanstack/react-router";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/registry.ts";
import { getWorkspaceRoleQuery } from "#atoms/workspace-members.ts";
import { appRuntime } from "#runtime/runtime.ts";

/**
 * A route guard for pages that need a permission: it sends everyone else to the Workspace home.
 * Components use `useWorkspacePermission`.
 */
export const requireWorkspacePermission =
  (permission: WorkspacePermission) =>
  async ({
    context: { workspaceId },
    params,
  }: {
    readonly context: { readonly workspaceId: WorkspaceId };
    readonly params: { readonly workspaceSlug: string };
  }) => {
    const role = await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getWorkspaceRoleQuery(workspaceId),
        { suspendOnWaiting: true }
      )
    );

    if (!hasPermission(role, permission)) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({ to: "/$workspaceSlug", params, replace: true });
    }
  };
