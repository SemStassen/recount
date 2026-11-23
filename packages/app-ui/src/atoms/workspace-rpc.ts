import type { WorkspaceId } from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import type { Effect } from "effect";
import { Atom, Reactivity } from "effect/reactivity";
import { RpcClient } from "effect/rpc";
import type { Rpc } from "effect/rpc";

import { rpcMutation, rpcQuery } from "./rpc.ts";
import type { AppRpc, RpcPayload } from "./rpc.ts";

type WorkspaceReactivityKeys = (
  workspaceId: WorkspaceId
) => ReadonlyArray<string>;

export const workspaceHeaders = (workspaceId: WorkspaceId) => ({
  [workspaceIdHeader]: workspaceId,
});

export const inWorkspace = <A, E, R>(
  workspaceId: WorkspaceId,
  reactivityKeys: WorkspaceReactivityKeys,
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    RpcClient.withHeaders(workspaceHeaders(workspaceId)),
    Reactivity.mutation(reactivityKeys(workspaceId))
  );

export const workspaceMutation = <Payload, Success, Failure>(
  mutation: Parameters<typeof rpcMutation<Payload, Success, Failure>>[0],
  { reactivityKeys }: { readonly reactivityKeys: WorkspaceReactivityKeys }
) =>
  Atom.family((workspaceId: WorkspaceId) =>
    rpcMutation(mutation, {
      reactivityKeys: reactivityKeys(workspaceId),
      headers: workspaceHeaders(workspaceId),
    })
  );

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
