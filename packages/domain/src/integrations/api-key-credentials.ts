import { Schema } from "effect";

export const ApiKeyCredentialsValue = Schema.Struct({
  apiKey: Schema.NonEmptyString,
  /** Only sources that sign in with a key pair, such as Early, take a secret. */
  apiSecret: Schema.optionalKey(Schema.NonEmptyString),
});
