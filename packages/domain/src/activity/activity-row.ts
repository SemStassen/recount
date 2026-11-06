import { Schema, Struct } from "effect";

import { Activity } from "./activity.ts";

export const ActivityRow = Schema.Struct({
  ...Activity.fields,
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});

/** What an update may change: never the id. */
export const ActivityValues = Schema.Struct(
  Struct.pick(ActivityRow.fields, ["name", "archivedAt"])
);
