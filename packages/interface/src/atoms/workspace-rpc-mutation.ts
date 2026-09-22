import type { WorkspaceId } from "@recount/kernel";
import type { Headers } from "effect/unstable/http";
import { Atom } from "effect/unstable/reactivity";

import { workspaceRpc } from "#/lib/services/workspace-rpc.ts";

interface RpcMutationInput<Payload> {
  readonly payload: Payload;
  readonly headers?: Headers.Input | undefined;
  readonly reactivityKeys?:
    | ReadonlyArray<unknown>
    | Readonly<Record<string, ReadonlyArray<unknown>>>
    | undefined;
}

/**
 * Binds workspace headers and invalidation keys to an RPC mutation.
 * Result state and execution remain owned by the supplied mutation atom.
 */
export const workspaceRpcMutation = <Payload, Success, Failure>(
  mutation: Atom.AtomResultFn<RpcMutationInput<Payload>, Success, Failure>,
  reactivityKeys: ReadonlyArray<string> = []
) =>
  Atom.family((workspaceId: WorkspaceId) => {
    const rpc = workspaceRpc(workspaceId);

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
          headers: rpc.headers,
          reactivityKeys: rpc.reactivityKeys(reactivityKeys),
        });
      }
    );
  });
