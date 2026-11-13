import { hasPermission } from "@recount/kernel";
import type { WorkspaceId, WorkspacePermission } from "@recount/kernel";
import { notFound } from "@tanstack/react-router";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/registry.ts";
import { getActingWorkspaceMemberQuery } from "#atoms/workspace-members.ts";
import { appRuntime } from "#runtime/runtime.ts";

/**
 * A route guard for pages that need a permission: it sends everyone else to the Workspace home.
 * Components use `useWorkspacePermission`.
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
        getActingWorkspaceMemberQuery(workspaceId),
        { suspendOnWaiting: true }
      )
    );

    if (!hasPermission(role, permission)) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw notFound();
    }
  };
