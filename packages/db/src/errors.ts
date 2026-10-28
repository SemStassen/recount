import { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";
import { Cause, Predicate } from "effect";
import { SqlError } from "effect/sql";

export const isConstraintError = (error: Cause.YieldableError) => {
  if (
    !(error instanceof EffectDrizzleQueryError) ||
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
