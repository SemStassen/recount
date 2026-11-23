import type { WorkspaceId } from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect } from "effect";
import { Reactivity } from "effect/reactivity";
import type { Rpc } from "effect/rpc";

import type { AppRpc, RpcPayload } from "#runtime/app-rpc-client.ts";

import { rpcQuery, rpcRequest } from "./rpc.ts";

type WorkspaceReactivityKeys = (
  workspaceId: WorkspaceId
) => ReadonlyArray<string>;

export const workspaceHeaders = (workspaceId: WorkspaceId) => ({
  [workspaceIdHeader]: workspaceId,
});

export const workspaceMutation = <Tag extends Rpc.Tag<AppRpc>>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys: WorkspaceReactivityKeys }
) =>
  Effect.fn(tag)(function* (
    workspaceId: WorkspaceId,
    payload: RpcPayload<Tag>
  ) {
    return yield* rpcRequest(tag, payload, {
      headers: workspaceHeaders(workspaceId),
    }).pipe(Reactivity.mutation(reactivityKeys(workspaceId)));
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
