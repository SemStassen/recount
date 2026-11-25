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

export const isLockTimeoutError = (error: Cause.YieldableError) => {
  const sqlError = unwrapSqlError(error);

  return (
    sqlError !== undefined &&
    Predicate.isTagged(sqlError.reason, "LockTimeoutError")
  );
};
