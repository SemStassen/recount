import type { WorkspaceId } from "@recount/kernel";
import { workspaceHeaders } from "@recount/protocol/workspace";
import { Atom } from "effect/reactivity";

import { rpcMutation } from "./rpc.ts";

// These read from a provider on request and change nothing, so they refresh no query.
export const listExternalScopesMutation = Atom.family(
  (workspaceId: WorkspaceId) =>
    rpcMutation("import/list-external-scopes", {
      reactivityKeys: [],
      headers: workspaceHeaders(workspaceId),
    })
);

export const previewImportMutation = Atom.family((workspaceId: WorkspaceId) =>
  rpcMutation("import/preview", {
    reactivityKeys: [],
    headers: workspaceHeaders(workspaceId),
  })
);
