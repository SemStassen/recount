import { Schema } from "effect";

import { HourlyRateFromString } from "#billing";

import { Workspace } from "./workspace.ts";

export const WorkspaceRow = Schema.Struct({
  ...Workspace.fields,
  hourlyRate: Schema.NullOr(HourlyRateFromString),
});
