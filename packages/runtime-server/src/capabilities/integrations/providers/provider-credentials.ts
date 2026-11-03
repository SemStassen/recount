import type { ImportSource } from "@recount/domain/integrations";
import { Schema } from "effect";

/** Linear is the one Connected Integration, so its credentials are the ones that are stored. */
export const LinearCredentials = Schema.Struct({
  provider: Schema.Literal("linear"),
  secrets: Schema.Struct({
    apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
  }),
});

export type LinearCredentials = typeof LinearCredentials.Type;

export const FloatCredentials = Schema.Struct({
  provider: Schema.Literal("float"),
  secrets: Schema.Struct({
    apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
  }),
});

export type FloatCredentials = typeof FloatCredentials.Type;

export const EarlyCredentials = Schema.Struct({
  provider: Schema.Literal("early"),
  secrets: Schema.Struct({
    apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
    apiSecret: Schema.RedactedFromValue(Schema.NonEmptyString),
  }),
});

export type EarlyCredentials = typeof EarlyCredentials.Type;

export const TogglCredentials = Schema.Struct({
  provider: Schema.Literal("toggl"),
  secrets: Schema.Struct({
    apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
  }),
});

export type TogglCredentials = typeof TogglCredentials.Type;

export const HarvestCredentials = Schema.Struct({
  provider: Schema.Literal("harvest"),
  secrets: Schema.Struct({
    accessToken: Schema.RedactedFromValue(Schema.NonEmptyString),
  }),
});

export type HarvestCredentials = typeof HarvestCredentials.Type;

/** What each Import Source needs to read an account, keyed by the source. */
export const ImportSourceCredentials = Schema.Union([
  FloatCredentials,
  EarlyCredentials,
  TogglCredentials,
  HarvestCredentials,
]).pipe(Schema.toTaggedUnion("provider")) satisfies {
  cases: Record<ImportSource, Schema.Top>;
};

export type ImportSourceCredentials = typeof ImportSourceCredentials.Type;

/** What each Integration Provider needs to read an account, keyed by the provider. */
export const ProviderCredentials = Schema.Union([
  LinearCredentials,
  ...ImportSourceCredentials.members,
]).pipe(Schema.toTaggedUnion("provider"));

export type ProviderCredentials = typeof ProviderCredentials.Type;
