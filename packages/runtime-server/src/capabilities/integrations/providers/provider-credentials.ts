import { ApiKeyCredentialsValue } from "@recount/domain/integrations";
import { Schema } from "effect";

const Secret = Schema.RedactedFromValue(ApiKeyCredentialsValue.fields.apiKey);

/** Linear is the one Connected Integration, so its credentials are the ones that are stored. */
export const LinearCredentials = Schema.Struct({
  provider: Schema.Literal("linear"),
  apiKey: Secret,
});

/** What each Import Source needs to read an account, keyed by the source. */
export const ImportSourceCredentials = Schema.Union([
  Schema.Struct({ provider: Schema.Literal("float"), apiKey: Secret }),
  Schema.Struct({
    provider: Schema.Literal("early"),
    apiKey: Secret,
    apiSecret: Secret,
  }),
  Schema.Struct({
    provider: Schema.Literal("harvest"),
    accessToken: Secret,
  }),
]).pipe(Schema.toTaggedUnion("provider"));

export type ImportSourceCredentials = typeof ImportSourceCredentials.Type;

/** What each Integration Provider needs to read an account, keyed by the provider. */
export const ProviderCredentials = Schema.Union([
  LinearCredentials,
  ...ImportSourceCredentials.members,
]).pipe(Schema.toTaggedUnion("provider"));

export type ProviderCredentials = typeof ProviderCredentials.Type;
