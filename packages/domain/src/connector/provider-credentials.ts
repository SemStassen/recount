import { ExternalScopeId } from "@recount/kernel";
import { Schema } from "effect";

import type {
  ImportSource,
  IntegrationProvider,
} from "./integration-provider.ts";

const NonEmptySecret = Schema.RedactedFromValue(
  Schema.Trim.check(Schema.isMinLength(1))
);

export const LinearCredentials = Schema.Struct({
  provider: Schema.Literal("linear"),
  secrets: Schema.Struct({
    apiKey: NonEmptySecret,
  }),
}).annotate({ identifier: "LinearCredentials" });

export type LinearCredentials = typeof LinearCredentials.Type;

export const FloatCredentials = Schema.Struct({
  provider: Schema.Literal("float"),
  secrets: Schema.Struct({
    apiKey: NonEmptySecret,
  }),
});

export type FloatCredentials = typeof FloatCredentials.Type;

export const EarlyCredentials = Schema.Struct({
  provider: Schema.Literal("early"),
  secrets: Schema.Struct({
    apiKey: NonEmptySecret,
    apiSecret: NonEmptySecret,
  }),
});

export type EarlyCredentials = typeof EarlyCredentials.Type;

/** A Toggl API token reaches every workspace of its user, so the credentials also name the workspace to read as external scope. */
export const TogglCredentials = Schema.Struct({
  provider: Schema.Literal("toggl"),
  secrets: Schema.Struct({
    apiKey: NonEmptySecret,
  }),
  externalScopeId: ExternalScopeId,
});

export type TogglCredentials = typeof TogglCredentials.Type;

/** A Harvest personal access token reaches every Harvest account of its user, so the credentials also name the account to read as external scope. */
export const HarvestCredentials = Schema.Struct({
  provider: Schema.Literal("harvest"),
  secrets: Schema.Struct({
    accessToken: NonEmptySecret,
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
  readonly cases: Record<ImportSource, Schema.Top>;
  readonly Type: { readonly provider: ImportSource };
};

export type ImportSourceCredentials = typeof ImportSourceCredentials.Type;

export const ProviderCredentials = Schema.Union([
  LinearCredentials,
  ...ImportSourceCredentials.members,
]).pipe(Schema.toTaggedUnion("provider")) satisfies {
  readonly cases: Record<IntegrationProvider, Schema.Top>;
  readonly Type: { readonly provider: IntegrationProvider };
};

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
