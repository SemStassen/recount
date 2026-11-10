import type { WorkspaceId } from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import type { Duration, Schema } from "effect";
import { Atom } from "effect/reactivity";
import type { Rpc } from "effect/rpc";

import { rpcMutation, rpcQuery } from "./rpc.ts";
import type { AppRpc, RpcPayload } from "./rpc.ts";

type WorkspaceReactivityKeys = (
  workspaceId: WorkspaceId
) => ReadonlyArray<string>;

export const workspaceHeaders = (workspaceId: WorkspaceId) => ({
  [workspaceIdHeader]: workspaceId,
});

/** Binds a mutation to each Workspace's headers and invalidation keys. */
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

/** Decodes query responses and supplies Workspace headers and invalidation keys. */
export const workspaceQuery = <Tag extends Rpc.Tag<AppRpc>, Decoded>(
  tag: Tag,
  {
    schema,
    reactivityKeys,
    idleTTL,
  }: {
    readonly schema: Schema.ConstraintDecoder<Decoded>;
    readonly reactivityKeys: WorkspaceReactivityKeys;
    readonly idleTTL?: Duration.Input;
  }
) => {
  const query = rpcQuery(tag, { schema, idleTTL });

  return (workspaceId: WorkspaceId, payload: RpcPayload<Tag>) =>
    query(payload, {
      headers: workspaceHeaders(workspaceId),
      reactivityKeys: reactivityKeys(workspaceId),
    });
};
