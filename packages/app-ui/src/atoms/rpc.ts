import type { AppRpcs } from "@recount/protocol/rpc/v1";
import { Effect, Exit, Schema } from "effect";
import type { Duration } from "effect";
import type { Headers } from "effect/http";
import { AsyncResult, Atom } from "effect/reactivity";
import { flatMap } from "effect/reactivity/AsyncResult";
import { RpcClient } from "effect/rpc";
import type { Rpc, RpcGroup } from "effect/rpc";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { revalidated } from "./revalidation.ts";

export type AppRpc = RpcGroup.Rpcs<typeof AppRpcs>;

export type RpcPayload<Tag extends Rpc.Tag<AppRpc>> = Rpc.PayloadConstructor<
  Rpc.ExtractTag<AppRpc, Tag>
>;

/** Everything an RPC can fail with, including transport and middleware errors. */
export type RpcFailure<Tag extends Rpc.Tag<AppRpc>> =
  ReturnType<typeof AppRpcClient.mutation<Tag>> extends Atom.AtomResultFn<
    infer _Input,
    infer _Success,
    infer Failure
  >
    ? Failure
    : never;

type QueryOptions = NonNullable<Parameters<typeof AppRpcClient.query>[2]>;

/** Decodes and caches query results by their source atom. */
export const rpcQuery = <Tag extends Rpc.Tag<AppRpc>, Decoded>(
  tag: Tag,
  {
    schema,
    reactivityKeys,
    idleTTL,
  }: {
    readonly schema: Schema.ConstraintDecoder<Decoded>;
    readonly reactivityKeys?: ReadonlyArray<string>;
    readonly idleTTL?: Duration.Input | undefined;
  }
) => {
  type Source = ReturnType<typeof AppRpcClient.query<Tag>>;

  const mapped = Atom.family((source: Source) => {
    const query = revalidated(
      source.pipe(
        Atom.mapResult(Schema.decodeUnknownExit(schema)),
        Atom.map(flattenDecoded)
      )
    );

    return idleTTL === undefined ? query : Atom.setIdleTTL(query, idleTTL);
  });

  return (payload: RpcPayload<Tag>, options: QueryOptions = {}) =>
    mapped(
      AppRpcClient.query(
        tag,
        payload,
        reactivityKeys === undefined ? options : { reactivityKeys, ...options }
      )
    );
};

interface MutationOptions<Decoded> {
  readonly schema: Schema.ConstraintDecoder<Decoded>;
  readonly reactivityKeys: ReadonlyArray<string>;
  readonly headers?: Headers.Input | undefined;
}

/**
 * Runs an RPC, decodes its response, and invalidates `reactivityKeys`. Writes run concurrently,
 * so a second save never interrupts the first.
 */
export function rpcMutation<Tag extends Rpc.Tag<AppRpc>, Decoded>(
  tag: Tag,
  options: MutationOptions<Decoded>
): Atom.AtomResultFn<
  RpcPayload<Tag>,
  Decoded,
  RpcFailure<Tag> | Schema.SchemaError
>;

// For a generic tag the client's failure resolves to every RPC's errors; the signature above
// narrows it to the failures of the RPC that `tag` names.
export function rpcMutation<Tag extends Rpc.Tag<AppRpc>, Decoded>(
  tag: Tag,
  { schema, reactivityKeys, headers }: MutationOptions<Decoded>
) {
  return AppRpcClient.runtime.fn<RpcPayload<Tag>>()(
    (payload) =>
      Effect.gen(function* () {
        const client = yield* AppRpcClient;
        const response = yield* client(tag, payload);

        return yield* Schema.decodeEffect(schema)(response);
      }).pipe(RpcClient.withHeaders(headers ?? {})),
    { reactivityKeys, concurrent: true }
  );
}

const flattenDecoded = <Success, Failure>(
  result: AsyncResult.AsyncResult<
    Exit.Exit<Success, Schema.SchemaError>,
    Failure
  >
): AsyncResult.AsyncResult<Success, Failure | Schema.SchemaError> =>
  flatMap(result, (decoded, previous) =>
    Exit.match(decoded, {
      onSuccess: (value) => AsyncResult.success(value, previous),
      onFailure: (cause) =>
        AsyncResult.failure(cause, { waiting: previous.waiting }),
    })
  );
