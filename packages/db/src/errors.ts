import { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";
import { Cause, Predicate, Schema } from "effect";
import { SqlError } from "effect/sql";

const unwrapSqlErrorFromCause = <E>(
  cause: Cause.Cause<E>
): SqlError.SqlError | undefined => {
  const squashed = Cause.squash(cause);

  if (SqlError.isSqlError(squashed)) {
    return squashed;
  }

  if (
    Schema.is(EffectDrizzleQueryError)(squashed) &&
    Cause.isCause(squashed.cause)
  ) {
    const inner = Cause.squash(squashed.cause);

    return SqlError.isSqlError(inner) ? inner : undefined;
  }

  return undefined;
};

export const isConstraintError = (error: Cause.YieldableError) => {
  const sqlError = unwrapSqlErrorFromCause(Cause.fail(error));

  return (
    sqlError !== undefined &&
    Predicate.isTagged(sqlError.reason, "ConstraintError")
  );
};

export const hasLockTimeout = <E>(cause: Cause.Cause<E>): boolean => {
  const sqlError = unwrapSqlErrorFromCause(cause);

  return (
    sqlError !== undefined &&
    Predicate.isTagged(sqlError.reason, "LockTimeoutError")
  );
};
