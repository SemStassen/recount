import type { AppRpcs } from "@recount/protocol/rpc/v1";
import { Duration, Exit, Schema } from "effect";
import type { Headers } from "effect/http";
import { AsyncResult, Atom } from "effect/reactivity";
import type { Rpc, RpcGroup } from "effect/rpc";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { withRevalidation } from "./revalidation.ts";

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

/**
 * For a query that a route loader reads. The registry drops an unsubscribed result after 400 ms,
 * and the route's component can subscribe later than that while its chunk downloads.
 */
export const routeLoaderIdleTtl = Duration.seconds(30);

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
    const query = source.pipe(
      Atom.mapResult(Schema.decodeUnknownExit(schema)),
      Atom.map(flattenDecoded),
      withRevalidation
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

interface MutationInput<Payload> {
  readonly payload: Payload;
  readonly reactivityKeys?: ReadonlyArray<string> | undefined;
  readonly headers?: Headers.Input | undefined;
}

export const rpcMutation = <Payload, Success, Failure, Decoded>(
  mutation: Atom.AtomResultFn<MutationInput<Payload>, Success, Failure>,
  {
    schema,
    reactivityKeys,
    headers,
  }: {
    readonly schema: Schema.ConstraintDecoder<Decoded>;
    readonly reactivityKeys: ReadonlyArray<string>;
    readonly headers?: Headers.Input | undefined;
  }
): Atom.AtomResultFn<Payload, Decoded, Failure | Schema.SchemaError> => {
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
