import type { WorkspaceId } from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import type { Rpc } from "effect/rpc";

import type { AppRpc } from "#runtime/app-rpc-client.ts";

import { rpcQuery } from "./rpc.ts";
import type { RpcPayload } from "./rpc.ts";

type WorkspaceReactivityKeys = (
  workspaceId: WorkspaceId
) => ReadonlyArray<string>;

export const workspaceHeaders = (workspaceId: WorkspaceId) => ({
  [workspaceIdHeader]: workspaceId,
});

export const workspaceQuery = <Tag extends Rpc.Tag<AppRpc>>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys: WorkspaceReactivityKeys }
) => {
  const query = rpcQuery(tag);

  return (workspaceId: WorkspaceId, payload: RpcPayload<Tag>) =>
    query(payload, {
      headers: workspaceHeaders(workspaceId),
      reactivityKeys: reactivityKeys(workspaceId),
    });
};
