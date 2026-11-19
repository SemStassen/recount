import type { AppRpcs } from "@recount/protocol/rpc/v1";
import { Duration, Exit, Schema } from "effect";
import type { Headers } from "effect/http";
import { AsyncResult, Atom } from "effect/reactivity";
import type { Rpc, RpcGroup } from "effect/rpc";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { withRevalidation } from "./with-revalidation.ts";

export type AppRpc = RpcGroup.Rpcs<typeof AppRpcs>;

export type RpcPayload<Tag extends Rpc.Tag<AppRpc>> = Rpc.PayloadConstructor<
  Rpc.ExtractTag<AppRpc, Tag>
>;

type QueryOptions = NonNullable<Parameters<typeof AppRpcClient.query>[2]>;

const flattenDecoded = <Success, Failure>(
  result: AsyncResult.AsyncResult<
    Exit.Exit<Success, Schema.SchemaError>,
    Failure
  >
): AsyncResult.AsyncResult<Success, Failure | Schema.SchemaError> =>
  result.pipe(
    AsyncResult.flatMap((decoded, previous) =>
      Exit.match(decoded, {
        onSuccess: (value) => AsyncResult.success(value, previous),
        onFailure: (cause) =>
          AsyncResult.failure(cause, { waiting: previous.waiting }),
      })
    )
  );

export type RpcSuccess<Tag extends Rpc.Tag<AppRpc>> = Rpc.Success<
  Rpc.ExtractTag<AppRpc, Tag>
>;

/** `Schema.Void` discards a result the UI does not read. */
export type DecoderOf<Wire, S extends Schema.ConstraintDecoder<unknown>> = S &
  ([Wire] extends [S["Encoded"]]
    ? unknown
    : S extends Schema.Void
      ? unknown
      : { readonly "schema cannot decode the RPC result": Wire });

export const rpcQuery = <
  Tag extends Rpc.Tag<AppRpc>,
  S extends Schema.ConstraintDecoder<unknown>,
>(
  tag: Tag,
  {
    schema,
    reactivityKeys,
  }: {
    readonly schema: DecoderOf<RpcSuccess<Tag>, S>;
    readonly reactivityKeys?: ReadonlyArray<string>;
  }
) => {
  type Source = ReturnType<typeof AppRpcClient.query<Tag>>;

  const mapped = Atom.family((source: Source) =>
    source.pipe(
      Atom.mapResult(Schema.decodeUnknownExit(schema)),
      Atom.map(flattenDecoded),
      withRevalidation
    )
  );

  return (payload: RpcPayload<Tag>, options: QueryOptions = {}) =>
    mapped(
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

export const rpcMutation = <
  Payload,
  Success,
  Failure,
  S extends Schema.ConstraintDecoder<unknown>,
>(
  mutation: Atom.AtomResultFn<MutationInput<Payload>, Success, Failure>,
  {
    schema,
    reactivityKeys,
    headers,
  }: {
    readonly schema: DecoderOf<Success, S>;
    readonly reactivityKeys: ReadonlyArray<string>;
    readonly headers?: Headers.Input | undefined;
  }
): Atom.AtomResultFn<Payload, S["Type"], Failure | Schema.SchemaError> => {
  const decoded = mutation.pipe(
    Atom.mapResult(Schema.decodeUnknownExit(schema)),
    Atom.map(flattenDecoded)
  );

  return Atom.writable(
    (get) => get(decoded),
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
};
