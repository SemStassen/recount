import { Schema } from "effect";

export const ApiKeyCredentialsValue = Schema.Struct({
  apiKey: Schema.NonEmptyString,
});
