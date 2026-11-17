import type { WorkspaceId } from "@recount/kernel";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import type { Schema } from "effect";
import { Atom } from "effect/reactivity";
import type { Rpc } from "effect/rpc";

import { rpcMutation, rpcQuery } from "./rpc.ts";
import type { AppRpc, DecoderOf, RpcPayload, RpcSuccess } from "./rpc.ts";

type WorkspaceReactivityKeys = (
  workspaceId: WorkspaceId
) => ReadonlyArray<string>;

export const workspaceHeaders = (workspaceId: WorkspaceId) => ({
  [workspaceIdHeader]: workspaceId,
});

export const workspaceMutation = <
  Payload,
  Success,
  Failure,
  S extends Schema.ConstraintDecoder<unknown>,
>(
  mutation: Parameters<typeof rpcMutation<Payload, Success, Failure, S>>[0],
  {
    schema,
    reactivityKeys,
  }: {
    readonly schema: DecoderOf<Success, S>;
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

export const workspaceQuery = <
  Tag extends Rpc.Tag<AppRpc>,
  S extends Schema.ConstraintDecoder<unknown>,
>(
  tag: Tag,
  {
    schema,
    reactivityKeys,
  }: {
    readonly schema: DecoderOf<RpcSuccess<Tag>, S>;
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
