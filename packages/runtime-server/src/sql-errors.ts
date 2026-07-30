import { RepositoryError } from "@recount/kernel";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import type { Cause, Schema } from "effect";

type FindOneError =
  | Cause.NoSuchElementError
  | EffectDrizzleQueryError
  | Schema.SchemaError;

export const mapUnexpectedError = (cause: unknown) =>
  new RepositoryError.Unexpected({ cause });

/**
 * Maps the typed failures produced by `SqlSchema.findOne`.
 *
 * The caller supplies the operation-specific meaning of an empty result.
 * Query execution and result decoding failures remain infrastructure concerns
 * and are wrapped in `RepositoryError.Unexpected` with their original cause.
 */
export const mapFindOneError = <E>(onMissing: () => E) =>
  function mapError(error: FindOneError): E | RepositoryError.Unexpected {
    return error._tag === "NoSuchElementError"
      ? onMissing()
      : mapUnexpectedError(error);
  };
