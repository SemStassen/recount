import type { WorkspaceId } from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import type { Effect, Schema } from "effect";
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

export const workspaceMutation = <Payload, Success, Failure, Decoded>(
  mutation: Parameters<
    typeof rpcMutation<Payload, Success, Failure, Decoded>
  >[0],
  {
    schema,
    reactivityKeys,
  }: {
    readonly schema: Schema.ConstraintDecoder<Decoded>;
    readonly reactivityKeys: WorkspaceReactivityKeys;
  }
) =>
  Atom.family((workspaceId: WorkspaceId) =>
    rpcMutation(mutation, {
      schema,
      reactivityKeys: reactivityKeys(workspaceId),
      headers: workspaceHeaders(workspaceId),
    })
  );

export const workspaceQuery = <Tag extends Rpc.Tag<AppRpc>, Decoded>(
  tag: Tag,
  {
    schema,
    reactivityKeys,
  }: {
    readonly schema: Schema.ConstraintDecoder<Decoded>;
    readonly reactivityKeys: WorkspaceReactivityKeys;
  }
) => {
  const query = rpcQuery(tag, { schema });

  return (workspaceId: WorkspaceId, payload: RpcPayload<Tag>) =>
    query(payload, {
      headers: workspaceHeaders(workspaceId),
      reactivityKeys: reactivityKeys(workspaceId),
    });
};
