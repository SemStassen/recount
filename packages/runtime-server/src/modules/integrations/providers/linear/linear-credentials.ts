import { Schema } from "effect";

/** The clear credential payload received for a Linear connection. */
const LinearCredentialsValue = Schema.Struct({
  apiKey: Schema.NonEmptyString,
});

export const LinearCredentials = Schema.RedactedFromValue(
  LinearCredentialsValue
);

export type LinearCredentials = typeof LinearCredentials.Type;
