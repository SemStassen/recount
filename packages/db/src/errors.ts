import { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";
import { Cause, Predicate, Schema } from "effect";
import { SqlError } from "effect/sql";

export const isConstraintError = (error: Cause.YieldableError) => {
  if (
    !Schema.is(EffectDrizzleQueryError)(error) ||
    !Cause.isCause(error.cause)
  ) {
    return false;
  }

  const cause = Cause.squash(error.cause);

  return (
    SqlError.isSqlError(cause) &&
    Predicate.isTagged(cause.reason, "ConstraintError")
  );
};
