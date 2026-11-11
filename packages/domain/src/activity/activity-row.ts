import { Schema, Struct } from "effect";

import { Activity } from "./activity.ts";

export const ActivityRow = Schema.Struct({
  ...Activity.fields,
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});

export const ActivityValues = Schema.Struct(
  Struct.omit(ActivityRow.fields, ["id"])
);
