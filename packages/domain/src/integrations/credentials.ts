import { Schema } from "effect";

export const ApiKeyCredentialsValue = Schema.Struct({
  apiKey: Schema.NonEmptyString,
});

/** Harvest reads with a personal access token. */
export const HarvestCredentialsValue = Schema.Struct({
  accessToken: Schema.NonEmptyString,
});

/** Early signs in with a key pair. */
export const EarlyCredentialsValue = Schema.Struct({
  apiKey: Schema.NonEmptyString,
  apiSecret: Schema.NonEmptyString,
});
