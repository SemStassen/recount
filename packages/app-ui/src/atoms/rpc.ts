import type { AppRpcs } from "@recount/protocol/rpc/v1";
import { Duration } from "effect";
import type { Headers } from "effect/http";
import { Atom } from "effect/reactivity";
import type { Rpc, RpcGroup } from "effect/rpc";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { withRevalidation } from "./with-revalidation.ts";

export type AppRpc = RpcGroup.Rpcs<typeof AppRpcs>;

export type RpcPayload<Tag extends Rpc.Tag<AppRpc>> = Rpc.PayloadConstructor<
  Rpc.ExtractTag<AppRpc, Tag>
>;

export type RpcSuccess<Tag extends Rpc.Tag<AppRpc>> = Rpc.Success<
  Rpc.ExtractTag<AppRpc, Tag>
>;

type QueryOptions = NonNullable<Parameters<typeof AppRpcClient.query>[2]>;

export const rpcQuery = <Tag extends Rpc.Tag<AppRpc>>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys?: ReadonlyArray<string> } = {}
) => {
  type Source = ReturnType<typeof AppRpcClient.query<Tag>>;

  const revalidated = Atom.family((source: Source) =>
    source.pipe(withRevalidation)
  );

  return (payload: RpcPayload<Tag>, options: QueryOptions = {}) =>
    revalidated(
      AppRpcClient.query(tag, payload, {
        reactivityKeys,
        timeToLive: Duration.seconds(30),
        ...options,
      })
    );
};

interface MutationInput<Payload> {
  readonly payload: Payload;
  readonly reactivityKeys?: ReadonlyArray<string> | undefined;
  readonly headers?: Headers.Input | undefined;
}

export const rpcMutation = <Payload, Success, Failure>(
  mutation: Atom.AtomResultFn<MutationInput<Payload>, Success, Failure>,
  {
    reactivityKeys,
    headers,
  }: {
    readonly reactivityKeys: ReadonlyArray<string>;
    readonly headers?: Headers.Input | undefined;
  }
): Atom.AtomResultFn<Payload, Success, Failure> =>
  Atom.writable(
    (get) => get(mutation),
    (ctx, input: Payload | Atom.Reset | Atom.Interrupt) => {
      if (input === Atom.Reset) {
        ctx.set(mutation, Atom.Reset);

        return;
      }

      if (input === Atom.Interrupt) {
        ctx.set(mutation, Atom.Interrupt);

        return;
      }

      ctx.set(mutation, { payload: input, reactivityKeys, headers });
    }
  );
