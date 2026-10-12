import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import type { Cause, Schema } from "effect";
import { Effect } from "effect";

/** Missing rows have caller-defined domain meaning; SQL and stored-data failures are defects. */
export const mapFindOneErrors =
  <E>({
    onEmptyResult,
  }: {
    readonly onEmptyResult: (e: Cause.NoSuchElementError) => E;
  }) =>
  <A, R>(
    self: Effect.Effect<
      A,
      EffectDrizzleQueryError | Schema.SchemaError | Cause.NoSuchElementError,
      R
    >
  ) =>
    Effect.catchTags(self, {
      EffectDrizzleQueryError: Effect.die,
      SchemaError: Effect.die,
      NoSuchElementError: (e) => Effect.fail(onEmptyResult(e)),
    });
