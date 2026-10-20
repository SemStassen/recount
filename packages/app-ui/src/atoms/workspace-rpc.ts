import type { WorkspaceId } from "@recount/kernel";
import { WORKSPACE_ID_HEADER } from "@recount/protocol/workspace";
import type { Duration, Schema } from "effect";
import { Atom } from "effect/reactivity";
import type { Rpc } from "effect/rpc";

import type { Acknowledgement } from "./acknowledged-query.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";
import type { AppRpc, RpcPayload } from "./rpc.ts";

type WorkspaceReactivityKeys = (
  workspaceId: WorkspaceId
) => ReadonlyArray<string>;

/** Binds a mutation to each Workspace's headers, invalidation keys, and cached queries. */
export const workspaceMutation = <Tag extends Rpc.Tag<AppRpc>, Decoded>(
  tag: Tag,
  {
    schema,
    reactivityKeys,
    acknowledge,
  }: {
    readonly schema: Schema.ConstraintDecoder<Decoded>;
    readonly reactivityKeys: WorkspaceReactivityKeys;
    readonly acknowledge?: (response: {
      readonly workspaceId: WorkspaceId;
      readonly value: Decoded;
      readonly payload: RpcPayload<Tag>;
    }) => ReadonlyArray<Acknowledgement>;
  }
) =>
  Atom.family((workspaceId: WorkspaceId) =>
    rpcMutation(tag, {
      schema,
      reactivityKeys: reactivityKeys(workspaceId),
      headers: workspaceHeaders(workspaceId),
      acknowledge:
        acknowledge === undefined
          ? undefined
          : (response) => acknowledge({ workspaceId, ...response }),
    })
  );

/** Decodes query responses and supplies workspace headers and invalidation keys. */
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

const workspaceHeaders = (workspaceId: WorkspaceId) => ({
  [WORKSPACE_ID_HEADER]: workspaceId,
});
