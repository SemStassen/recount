import { Schema } from "effect";

/** The clear credential payload received for a Linear connection. */
export const LinearCredentialsValue = Schema.Struct({
  apiKey: Schema.NonEmptyString,
});
