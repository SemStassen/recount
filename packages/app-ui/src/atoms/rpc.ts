import type { AppRpcs } from "@recount/protocol/rpc/v1";
import { Effect, Exit, Schema } from "effect";
import type { Duration } from "effect";
import type { Headers } from "effect/http";
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity";
import { flatMap } from "effect/reactivity/AsyncResult";
import type { Rpc, RpcGroup } from "effect/rpc";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { acknowledgedQuery } from "./acknowledged-query.ts";
import type { Acknowledgement } from "./acknowledged-query.ts";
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
      acknowledgedQuery(
        source.pipe(
          Atom.mapResult(Schema.decodeUnknownExit(schema)),
          Atom.map(flattenDecoded)
        )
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

/**
 * Runs an RPC and decodes its response, then applies its acknowledgements before invalidating
 * `reactivityKeys`. Writes run concurrently, so a second save never interrupts the first.
 */
export const rpcMutation = <Tag extends Rpc.Tag<AppRpc>, Decoded>(
  tag: Tag,
  {
    schema,
    reactivityKeys,
    headers,
    acknowledge,
  }: {
    readonly schema: Schema.ConstraintDecoder<Decoded>;
    readonly reactivityKeys: ReadonlyArray<string>;
    readonly headers?: Headers.Input | undefined;
    readonly acknowledge?:
      | ((response: {
          readonly value: Decoded;
          readonly payload: RpcPayload<Tag>;
        }) => ReadonlyArray<Acknowledgement>)
      | undefined;
  }
): Atom.AtomResultFn<
  RpcPayload<Tag>,
  Decoded,
  RpcFailure<Tag> | Schema.SchemaError
> =>
  AppRpcClient.runtime.fn<RpcPayload<Tag>>()(
    (payload) =>
      Effect.gen(function* () {
        // SAFETY: the flat client calls the RPC that `tag` names with its payload and fails with
        // that RPC's errors; its overloads only fail to resolve for a generic tag.
        // oxlint-disable-next-line anti-slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- See SAFETY above.
        const call = (yield* AppRpcClient) as unknown as (
          tag: Tag,
          payload: RpcPayload<Tag>,
          options: { readonly headers: Headers.Input | undefined }
        ) => Effect.Effect<unknown, RpcFailure<Tag>>;

        const response = yield* call(tag, payload, { headers });
        const value = yield* Schema.decodeUnknownEffect(schema)(response);

        if (acknowledge !== undefined) {
          const registry = yield* AtomRegistry.AtomRegistry;

          for (const apply of acknowledge({ value, payload })) {
            apply(registry);
          }
        }

        return value;
      }),
    { reactivityKeys, concurrent: true }
  );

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
