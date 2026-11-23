import { ExternalScopeId } from "@recount/kernel";
import { Schema } from "effect";

import type { ImportSource } from "./integration-provider.ts";

export const LinearCredentials = Schema.Struct({
  provider: Schema.Literal("linear"),
  secrets: Schema.Struct({
    apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
  }),
}).annotate({ identifier: "LinearCredentials" });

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

/** A Toggl API token reaches every workspace of its user, so the credentials also name the workspace to read as external scope. */
export const TogglCredentials = Schema.Struct({
  provider: Schema.Literal("toggl"),
  secrets: Schema.Struct({
    apiKey: Schema.RedactedFromValue(Schema.NonEmptyString),
  }),
  externalScopeId: ExternalScopeId,
});

export type TogglCredentials = typeof TogglCredentials.Type;

/** A Harvest personal access token reaches every Harvest account of its user, so the credentials also name the account to read as external scope. */
export const HarvestCredentials = Schema.Struct({
  provider: Schema.Literal("harvest"),
  secrets: Schema.Struct({
    accessToken: Schema.RedactedFromValue(Schema.NonEmptyString),
  }),
  externalScopeId: ExternalScopeId,
});

export type HarvestCredentials = typeof HarvestCredentials.Type;

export const ImportSourceCredentials = Schema.Union([
  FloatCredentials,
  EarlyCredentials,
  TogglCredentials,
  HarvestCredentials,
]).pipe(
  Schema.annotate({ identifier: "ImportSourceCredentials" }),
  Schema.toTaggedUnion("provider")
) satisfies {
  cases: Record<ImportSource, Schema.Top>;
};

export type ImportSourceCredentials = typeof ImportSourceCredentials.Type;

export const ProviderCredentials = Schema.Union([
  LinearCredentials,
  ...ImportSourceCredentials.members,
]).pipe(Schema.toTaggedUnion("provider"));

export type ProviderCredentials = typeof ProviderCredentials.Type;

export const UnscopedImportCredentials = Schema.Union([
  Schema.Struct({
    provider: TogglCredentials.fields.provider,
    secrets: TogglCredentials.fields.secrets,
  }),
  Schema.Struct({
    provider: HarvestCredentials.fields.provider,
    secrets: HarvestCredentials.fields.secrets,
  }),
]).pipe(
  Schema.annotate({ identifier: "UnscopedImportCredentials" }),
  Schema.toTaggedUnion("provider")
);

export type UnscopedImportCredentials = typeof UnscopedImportCredentials.Type;
