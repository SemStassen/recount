import type { WorkspaceId } from "@recount/kernel";
import { WORKSPACE_ID_HEADER } from "@recount/protocol/workspace";
import type { Duration, Schema } from "effect";
import type { Headers } from "effect/http";
import { Atom } from "effect/reactivity";
import type { Rpc } from "effect/rpc";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import type { AppRpc } from "./rpc.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";

interface WorkspaceOptions {
  readonly reactivityKeys?: (workspaceId: WorkspaceId) => ReadonlyArray<string>;
}

/** Decodes responses and adds workspace context; mutation state remains shared. */
export const workspaceMutation = <Payload, Success, Failure, Decoded>(
  source: Atom.AtomResultFn<RpcMutationInput<Payload>, Success, Failure>,
  options: WorkspaceOptions & {
    readonly schema: Schema.ConstraintDecoder<Decoded>;
  }
) => {
  const mutation = rpcMutation(source, { schema: options.schema });

  return Atom.family((workspaceId: WorkspaceId) => {
    const rpcOptions = workspaceRpcOptions(workspaceId, options.reactivityKeys);

    return Atom.writable(
      (get) => get(mutation),
      (
        ctx,
        input: { readonly payload: Payload } | Atom.Reset | Atom.Interrupt
      ) => {
        if (input === Atom.Reset || input === Atom.Interrupt) {
          ctx.set(mutation, input);

          return;
        }

        ctx.set(mutation, {
          payload: input.payload,
          ...rpcOptions,
        });
      }
    );
  });
};

/** Decodes query responses and supplies workspace headers and invalidation keys. */
export const workspaceQuery = <Tag extends Rpc.Tag<AppRpc>, Decoded>(
  tag: Tag,
  options: WorkspaceOptions & {
    readonly schema: Schema.ConstraintDecoder<Decoded>;
    readonly idleTTL?: Duration.Input;
  }
) => {
  const query = rpcQuery(tag, {
    schema: options.schema,
    idleTTL: options.idleTTL,
  });

  return (
    workspaceId: WorkspaceId,
    payload: Rpc.PayloadConstructor<Rpc.ExtractTag<AppRpc, Tag>>
  ) => {
    const rpcOptions = workspaceRpcOptions(workspaceId, options.reactivityKeys);

    return query(payload, rpcOptions);
  };
};

interface RpcMutationInput<Payload> {
  readonly payload: Payload;
  readonly headers?: Headers.Input | undefined;
  readonly reactivityKeys?:
    | ReadonlyArray<unknown>
    | Readonly<Record<string, ReadonlyArray<unknown>>>
    | undefined;
}

const workspaceRpcOptions = (
  workspaceId: WorkspaceId,
  keys: (
    workspaceId: WorkspaceId
  ) => ReadonlyArray<string> = workspaceReactivityKeys
) => ({
  headers: {
    [WORKSPACE_ID_HEADER]: workspaceId,
  },
  reactivityKeys: keys(workspaceId),
});
