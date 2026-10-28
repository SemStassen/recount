import { Schema } from "effect";

import { HourlyRateFromString } from "#billing";

import { Project } from "./project.ts";

export const ProjectRow = Schema.Struct({
  ...Project.fields,
  hourlyRate: Schema.NullOr(HourlyRateFromString),
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});
