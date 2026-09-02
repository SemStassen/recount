import * as S from "effect/Schema";

/** The clear credential payload received for a Linear connection. */
const LinearCredentialsValue = S.Struct({
  apiKey: S.NonEmptyString,
});

export type LinearCredentials = typeof LinearCredentials.Type;
export const LinearCredentials = S.RedactedFromValue(LinearCredentialsValue);
