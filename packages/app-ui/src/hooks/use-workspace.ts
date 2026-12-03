import type { WorkspaceView } from "@recount/protocol/rpc/workspace";
import { Array, Option } from "effect";

import { listWorkspacesQuery } from "#atoms/workspace.ts";

import { useQuerySuspense } from "./use-query-suspense.ts";
import { useWorkspaceId } from "./use-workspace-id.ts";

/** The open Workspace, read from the live Workspace list so edits show up without navigation. */
export function useWorkspace(): WorkspaceView {
  const workspaceId = useWorkspaceId();

  const workspaces = useQuerySuspense(listWorkspacesQuery);

  return Array.findFirst(workspaces, ({ id }) => id === workspaceId).pipe(
    Option.getOrThrow
  );
}
