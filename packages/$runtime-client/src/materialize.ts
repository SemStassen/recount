import type { SchemaIssue } from "effect";
import { Effect, Schema } from "effect";

/** Materializes schema construction failures into SchemaError so caller-facing
 * error channels keep a single validation error type. */
export const materialize = <A>(
  effect: Effect.Effect<A, SchemaIssue.Issue>
): Effect.Effect<A, Schema.SchemaError> =>
  effect.pipe(Effect.mapError((issue) => new Schema.SchemaError(issue)));
