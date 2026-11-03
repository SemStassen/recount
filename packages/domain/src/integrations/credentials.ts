import { Schema } from "effect";

export const ApiKeyCredentialsValue = Schema.Struct({
  apiKey: Schema.NonEmptyString,
});

export type ApiKeyCredentialsValue = typeof ApiKeyCredentialsValue.Type;

/** Harvest reads with a personal access token. */
export const HarvestCredentialsValue = Schema.Struct({
  accessToken: Schema.NonEmptyString,
});

export type HarvestCredentialsValue = typeof HarvestCredentialsValue.Type;

/** Early signs in with a key pair. */
export const EarlyCredentialsValue = Schema.Struct({
  apiKey: Schema.NonEmptyString,
  apiSecret: Schema.NonEmptyString,
});

export type EarlyCredentialsValue = typeof EarlyCredentialsValue.Type;
