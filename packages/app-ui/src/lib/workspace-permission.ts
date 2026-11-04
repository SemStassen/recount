import { hasPermission } from "@recount/kernel";
import type { WorkspaceId, WorkspacePermission } from "@recount/kernel";
import { AtomRegistry } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/registry.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";
import { appRuntime } from "#runtime/runtime.ts";

/** For route guards, which run outside React. Components use `useWorkspacePermission`. */
export const hasWorkspacePermission = async (
  workspaceId: WorkspaceId,
  permission: WorkspacePermission
) => {
  const { role } = await appRuntime.runPromise(
    AtomRegistry.getResult(
      appAtomRegistry,
      getSelfWorkspaceMemberQuery(workspaceId),
      { suspendOnWaiting: true }
    )
  );

  return hasPermission(role, permission);
};
