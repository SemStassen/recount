import {
  ApiKeyCredentialsValue,
  EarlyCredentialsValue,
} from "@recount/domain/integrations";
import { Schema } from "effect";

/** What each Import Source needs to read an account, keyed by the source. */
export const ImportSourceCredentials = Schema.Union([
  Schema.Struct({
    provider: Schema.Literal("float"),
    credentials: Schema.RedactedFromValue(ApiKeyCredentialsValue),
  }),
  Schema.Struct({
    provider: Schema.Literal("early"),
    credentials: Schema.RedactedFromValue(EarlyCredentialsValue),
  }),
  Schema.Struct({
    provider: Schema.Literal("harvest"),
    credentials: Schema.RedactedFromValue(ApiKeyCredentialsValue),
  }),
]).pipe(Schema.toTaggedUnion("provider"));

export type ImportSourceCredentials = typeof ImportSourceCredentials.Type;

/** What each Integration Provider needs to read an account, keyed by the provider. */
export const ProviderCredentials = Schema.Union([
  Schema.Struct({
    provider: Schema.Literal("linear"),
    credentials: Schema.RedactedFromValue(ApiKeyCredentialsValue),
  }),
  ...ImportSourceCredentials.members,
]).pipe(Schema.toTaggedUnion("provider"));

export type ProviderCredentials = typeof ProviderCredentials.Type;
