import { Slug, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";

import { CurrencyCode, HourlyRate } from "#billing";

export const Workspace = Schema.Struct({
  id: WorkspaceId,
  name: Schema.Trimmed.check(Schema.isMinLength(1)),
  slug: Slug,
  currency: CurrencyCode,
  hourlyRate: Schema.NullOr(HourlyRate),
});

export type Workspace = typeof Workspace.Type;

export const workspaceDefaults = {
  currency: CurrencyCode.make("EUR"),
  hourlyRate: null,
} satisfies Pick<Workspace, "currency" | "hourlyRate">;

export const WorkspacePatch = Schema.Struct({
  name: Schema.optionalKey(Workspace.fields.name),
  currency: Schema.optionalKey(Workspace.fields.currency),
  hourlyRate: Schema.optionalKey(Workspace.fields.hourlyRate),
});

export type WorkspacePatch = typeof WorkspacePatch.Type;
