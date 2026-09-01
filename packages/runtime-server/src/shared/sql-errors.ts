import { RepositoryError } from "@recount/kernel";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import type { Cause, Schema } from "effect";
import { Effect } from "effect";

type SqlSchemaExecutionFailure = EffectDrizzleQueryError | Schema.SchemaError;

type SqlSchemaFindOneFailure =
  | SqlSchemaExecutionFailure
  | Cause.NoSuchElementError;

export const mapUnexpectedError = (cause: unknown) =>
  new RepositoryError.Unexpected({ cause });

/** Maps query execution and result-decoding failures from `SqlSchema`. */
export const mapSqlSchemaErrors = <A, R>(
  self: Effect.Effect<A, SqlSchemaExecutionFailure, R>
): Effect.Effect<A, RepositoryError.Unexpected, R> =>
  Effect.catchTags(self, {
    EffectDrizzleQueryError: (e) => Effect.fail(mapUnexpectedError(e)),
    SchemaError: (e) => Effect.fail(mapUnexpectedError(e)),
  });

/**
 * Maps failures produced by `SqlSchema.findOne`.
 *
 * The caller supplies the operation-specific meaning of an empty result.
 * Query execution and result decoding failures remain infrastructure concerns.
 */
export const mapFindOneErrors =
  <E>({
    onEmptyResult,
  }: {
    readonly onEmptyResult: (e: Cause.NoSuchElementError) => E;
  }) =>
  <A, R>(
    self: Effect.Effect<A, SqlSchemaFindOneFailure, R>
  ): Effect.Effect<A, E | RepositoryError.Unexpected, R> =>
    Effect.catchTags(self, {
      EffectDrizzleQueryError: (e) => Effect.fail(mapUnexpectedError(e)),
      SchemaError: (e) => Effect.fail(mapUnexpectedError(e)),
      NoSuchElementError: (e) => Effect.fail(onEmptyResult(e)),
    });
