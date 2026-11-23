import type { WorkspaceId } from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect } from "effect";
import { Reactivity } from "effect/reactivity";
import type { Rpc } from "effect/rpc";

import type { AppRpc, RpcPayload } from "#runtime/app-rpc-client.ts";
import { CurrentWorkspace } from "#runtime/current-workspace.ts";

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
  Effect.fn(tag)(function* (payload: RpcPayload<Tag>) {
    const currentWorkspace = yield* CurrentWorkspace;

    return yield* rpcRequest(tag, payload, {
      headers: workspaceHeaders(currentWorkspace.id),
    }).pipe(Reactivity.mutation(reactivityKeys(currentWorkspace.id)));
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
