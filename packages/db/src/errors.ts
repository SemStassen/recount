import { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";
import { Cause, Predicate, Schema } from "effect";
import { SqlError } from "effect/sql";

const findSqlErrorInCause = <E>(
  cause: Cause.Cause<E>
): SqlError.SqlError | undefined => {
  for (const reason of cause.reasons) {
    if (
      !Predicate.isTagged(reason, "Fail") &&
      !Predicate.isTagged(reason, "Die")
    ) {
      continue;
    }

    const value = Predicate.isTagged(reason, "Fail")
      ? reason.error
      : reason.defect;

    if (SqlError.isSqlError(value)) {
      return value;
    }

    if (
      Schema.is(EffectDrizzleQueryError)(value) &&
      Cause.isCause(value.cause)
    ) {
      const found = findSqlErrorInCause(value.cause);

      if (found !== undefined) {
        return found;
      }
    }
  }

  return undefined;
};

export const isConstraintError = (error: Cause.YieldableError) => {
  let sqlError: SqlError.SqlError | undefined;

  if (SqlError.isSqlError(error)) {
    sqlError = error;
  } else if (
    Schema.is(EffectDrizzleQueryError)(error) &&
    Cause.isCause(error.cause)
  ) {
    sqlError = findSqlErrorInCause(error.cause);
  }

  return (
    sqlError !== undefined &&
    Predicate.isTagged(sqlError.reason, "ConstraintError")
  );
};

export const hasLockTimeout = <E>(cause: Cause.Cause<E>): boolean => {
  const sqlError = findSqlErrorInCause(cause);

  return (
    sqlError !== undefined &&
    Predicate.isTagged(sqlError.reason, "LockTimeoutError")
  );
};
