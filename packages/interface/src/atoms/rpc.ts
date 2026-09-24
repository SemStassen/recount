import type { AppRpcs } from "@recount/protocol/rpc/v1";
import { Exit, Schema } from "effect";
import { AsyncResult, Atom } from "effect/unstable/reactivity";
import { flatMap } from "effect/unstable/reactivity/AsyncResult";
import type { Rpc, RpcGroup } from "effect/unstable/rpc";

import { AppRpcClient } from "#lib/services/rpc-client.ts";

export type AppRpc = RpcGroup.Rpcs<typeof AppRpcs>;

type QueryOptions = NonNullable<Parameters<typeof AppRpcClient.query>[2]>;

interface DecodeOptions<Decoded> {
  readonly schema: Schema.ConstraintDecoder<Decoded>;
}

/** Decodes and caches query results by their source atom. */
export const rpcQuery = <Tag extends Rpc.Tag<AppRpc>, Decoded>(
  tag: Tag,
  { schema }: DecodeOptions<Decoded>
) => {
  type Source = ReturnType<typeof AppRpcClient.query<Tag>>;

  const mapped = Atom.family((source: Source) =>
    source.pipe(
      Atom.mapResult(Schema.decodeUnknownExit(schema)),
      Atom.map(flattenDecoded)
    )
  );

  return (
    payload: Rpc.PayloadConstructor<Rpc.ExtractTag<AppRpc, Tag>>,
    options: QueryOptions = {}
  ) => mapped(AppRpcClient.query(tag, payload, options));
};

/** Decodes successful mutation responses while preserving writes and controls. */
export const rpcMutation = <Input, Success, Failure, Decoded>(
  mutation: Atom.AtomResultFn<Input, Success, Failure>,
  { schema }: DecodeOptions<Decoded>
) =>
  mutation.pipe(
    Atom.mapResult(Schema.decodeUnknownExit(schema)),
    Atom.map(flattenDecoded)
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
