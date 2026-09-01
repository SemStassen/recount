import * as S from "effect/Schema";

/** The decrypted credential payload stored for a Linear connection. */
export type LinearCredentials = typeof LinearCredentials.Type;
export const LinearCredentials = S.Struct({
  apiKey: S.NonEmptyString,
});
