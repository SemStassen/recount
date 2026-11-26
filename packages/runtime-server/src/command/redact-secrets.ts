import { Array, Option, Predicate, Record } from "effect";
import type { Schema } from "effect";

const redactedSecret = "<redacted>";

const replaceSecrets = (
  secrets: ReadonlyArray<string>,
  encoded: Schema.Json
): Schema.Json => {
  if (Predicate.isString(encoded)) {
    if (secrets.includes(encoded)) {
      return redactedSecret;
    }

    return encoded;
  }

  if (
    encoded === null ||
    Predicate.isNumber(encoded) ||
    Predicate.isBoolean(encoded)
  ) {
    return encoded;
  }

  if (Array.isArray<Schema.Json>(encoded)) {
    return encoded.map((item) => replaceSecrets(secrets, item));
  }

  return Record.map(encoded, (item) => replaceSecrets(secrets, item));
};

const stringValuesOf = (encoded: Schema.Json): ReadonlyArray<string> => {
  if (Predicate.isString(encoded)) {
    return [encoded];
  }

  if (
    encoded === null ||
    Predicate.isNumber(encoded) ||
    Predicate.isBoolean(encoded)
  ) {
    return [];
  }

  if (Array.isArray<Schema.Json>(encoded)) {
    return encoded.flatMap(stringValuesOf);
  }

  return Object.values(encoded).flatMap(stringValuesOf);
};

/**
 * Replaces every encoded value that is one of `secrets`. Answers `None` when a secret is still in a
 * string value, such as one that the encoding folds into a longer string. Key names are not
 * values, and an empty secret hides nothing.
 */
export const redactSecrets = (
  secrets: ReadonlyArray<string>,
  encoded: Schema.Json
): Option.Option<Schema.Json> => {
  const hidden = secrets.filter((secret) => secret.length > 0);
  const redacted = replaceSecrets(hidden, encoded);

  if (
    stringValuesOf(redacted).some((value) =>
      hidden.some((secret) => value.includes(secret))
    )
  ) {
    return Option.none();
  }

  return Option.some(redacted);
};
