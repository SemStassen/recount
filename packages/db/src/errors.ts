import { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";
import { Cause, Predicate, Schema } from "effect";
import { SqlError } from "effect/sql";

const unwrapSqlError = (
  error: Cause.YieldableError
): SqlError.SqlError | undefined => {
  if (SqlError.isSqlError(error)) {
    return error;
  }

  if (
    !Schema.is(EffectDrizzleQueryError)(error) ||
    !Cause.isCause(error.cause)
  ) {
    return undefined;
  }

  const cause = Cause.squash(error.cause);

  return SqlError.isSqlError(cause) ? cause : undefined;
};

export const isConstraintError = (error: Cause.YieldableError) => {
  const sqlError = unwrapSqlError(error);

  return (
    sqlError !== undefined &&
    Predicate.isTagged(sqlError.reason, "ConstraintError")
  );
};

export const hasLockTimeout = <E>(cause: Cause.Cause<E>): boolean => {
  const squashed = Cause.squash(cause);

  if (SqlError.isSqlError(squashed)) {
    return Predicate.isTagged(squashed.reason, "LockTimeoutError");
  }

  if (
    Schema.is(EffectDrizzleQueryError)(squashed) &&
    Cause.isCause(squashed.cause)
  ) {
    const inner = Cause.squash(squashed.cause);

    return (
      SqlError.isSqlError(inner) &&
      Predicate.isTagged(inner.reason, "LockTimeoutError")
    );
  }

  return false;
};
