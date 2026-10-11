import type { AppRpcs } from "@recount/protocol/rpc/v1";
import { Exit, Schema } from "effect";
import type { Duration } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";
import { flatMap } from "effect/reactivity/AsyncResult";
import type { Rpc, RpcGroup } from "effect/rpc";

import { AppRpcClient } from "#lib/services/rpc-client.ts";

export type AppRpc = RpcGroup.Rpcs<typeof AppRpcs>;

type QueryOptions = NonNullable<Parameters<typeof AppRpcClient.query>[2]>;

interface RpcOptions<Decoded> {
  readonly schema: Schema.ConstraintDecoder<Decoded>;
  readonly reactivityKeys?: ReadonlyArray<string>;
}

/** Decodes and caches query results by their source atom. */
export const rpcQuery = <Tag extends Rpc.Tag<AppRpc>, Decoded>(
  tag: Tag,
  {
    schema,
    reactivityKeys,
    idleTTL,
  }: RpcOptions<Decoded> & {
    readonly idleTTL?: Duration.Input | undefined;
  }
) => {
  type Source = ReturnType<typeof AppRpcClient.query<Tag>>;

  const mapped = Atom.family((source: Source) => {
    const decoded = source.pipe(
      Atom.mapResult(Schema.decodeUnknownExit(schema)),
      Atom.map(flattenDecoded)
    );

    return idleTTL === undefined
      ? decoded
      : decoded.pipe(Atom.setIdleTTL(idleTTL));
  });

  return (
    payload: Rpc.PayloadConstructor<Rpc.ExtractTag<AppRpc, Tag>>,
    options: QueryOptions = {}
  ) =>
    mapped(
      AppRpcClient.query(
        tag,
        payload,
        reactivityKeys === undefined ? options : { reactivityKeys, ...options }
      )
    );
};

/** Decodes successful mutation responses while preserving writes and controls. */
export const rpcMutation = <Input extends object, Success, Failure, Decoded>(
  mutation: Atom.AtomResultFn<Input, Success, Failure>,
  { schema, reactivityKeys }: RpcOptions<Decoded>
) => {
  const decoded = mutation.pipe(
    Atom.mapResult(Schema.decodeUnknownExit(schema)),
    Atom.map(flattenDecoded)
  );

  if (reactivityKeys === undefined) {
    return decoded;
  }

  return Atom.writable(
    (get) => get(decoded),
    (ctx, input: Input | Atom.Reset | Atom.Interrupt) => {
      if (input === Atom.Reset || input === Atom.Interrupt) {
        ctx.set(decoded, input);

        return;
      }

      ctx.set(decoded, { reactivityKeys, ...input });
    }
  );
};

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
