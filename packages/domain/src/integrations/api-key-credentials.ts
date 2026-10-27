import { Schema } from "effect";

/** The clear credential payload for a provider that authenticates with an API key. */
export const ApiKeyCredentialsValue = Schema.Struct({
  apiKey: Schema.NonEmptyString,
});
