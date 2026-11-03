import { ApiKeyCredentialsValue } from "@recount/domain/integrations";
import { Schema } from "effect";

const Secret = Schema.RedactedFromValue(ApiKeyCredentialsValue.fields.apiKey);

/** Linear is the one Connected Integration, so its credentials are the ones that are stored. */
export const LinearCredentials = Schema.Struct({
  provider: Schema.Literal("linear"),
  apiKey: Secret,
});

export type LinearCredentials = typeof LinearCredentials.Type;

export const FloatCredentials = Schema.Struct({
  provider: Schema.Literal("float"),
  apiKey: Secret,
});

export type FloatCredentials = typeof FloatCredentials.Type;

export const EarlyCredentials = Schema.Struct({
  provider: Schema.Literal("early"),
  apiKey: Secret,
  apiSecret: Secret,
});

export type EarlyCredentials = typeof EarlyCredentials.Type;

export const HarvestCredentials = Schema.Struct({
  provider: Schema.Literal("harvest"),
  accessToken: Secret,
});

export type HarvestCredentials = typeof HarvestCredentials.Type;

/** What each Import Source needs to read an account, keyed by the source. */
export const ImportSourceCredentials = Schema.Union([
  FloatCredentials,
  EarlyCredentials,
  HarvestCredentials,
]).pipe(Schema.toTaggedUnion("provider"));

export type ImportSourceCredentials = typeof ImportSourceCredentials.Type;

/** What each Integration Provider needs to read an account, keyed by the provider. */
export const ProviderCredentials = Schema.Union([
  LinearCredentials,
  ...ImportSourceCredentials.members,
]).pipe(Schema.toTaggedUnion("provider"));

export type ProviderCredentials = typeof ProviderCredentials.Type;
