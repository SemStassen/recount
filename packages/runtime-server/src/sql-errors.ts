import { RepositoryError } from "@recount/core";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import type { Cause, Schema } from "effect";
import { SqlError } from "effect/unstable/sql";

type FindOneError =
  | Cause.NoSuchElementError
  | EffectDrizzleQueryError
  | Schema.SchemaError;

/**
 * Maps the typed failures produced by `SqlSchema.findOne`.
 *
 * The caller supplies the operation-specific meaning of an empty result.
 * Query execution and result decoding failures remain infrastructure concerns
 * and are wrapped in `RepositoryError` with their original cause.
 */
export const mapFindOneError = <E>(onMissing: () => E) =>
  function mapError(error: FindOneError): E | RepositoryError {
    return error._tag === "NoSuchElementError"
      ? onMissing()
      : new RepositoryError({ cause: error });
  };

const constraintFromDriverError = (error: unknown): string | undefined => {
  if (
    typeof error !== "object" ||
    error === null ||
    !("constraint" in error) ||
    typeof error.constraint !== "string"
  ) {
    return undefined;
  }

  const constraint = error.constraint.trim();
  return constraint.length > 0 ? constraint : undefined;
};

export const uniqueViolationConstraint = (
  error: unknown
): string | undefined => {
  if (!(error instanceof EffectDrizzleQueryError)) {
    return undefined;
  }
  if (!SqlError.isSqlError(error.cause)) {
    return undefined;
  }

  const { reason } = error.cause;
  if (reason._tag !== "UniqueViolation") {
    return undefined;
  }

  return reason.constraint === "unknown"
    ? constraintFromDriverError(reason.cause)
    : reason.constraint;
};
