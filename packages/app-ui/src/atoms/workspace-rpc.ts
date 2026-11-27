import type { WorkspaceId } from "@recount/kernel";
import { workspaceHeaders } from "@recount/protocol/workspace";

import type { AtomRpcPayload, AtomRpcTag } from "#runtime/atom-rpc-client.ts";

import { rpcQuery } from "./rpc.ts";

type WorkspaceReactivityKeys = (
  workspaceId: WorkspaceId
) => ReadonlyArray<string>;

export const workspaceQuery = <Tag extends AtomRpcTag>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys: WorkspaceReactivityKeys }
) => {
  const query = rpcQuery(tag);

  return (workspaceId: WorkspaceId, payload: AtomRpcPayload<Tag>) =>
    query(payload, {
      headers: workspaceHeaders(workspaceId),
      reactivityKeys: reactivityKeys(workspaceId),
    });
};
