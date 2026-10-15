import { Schema } from "effect";

import { Activity } from "./activity.ts";

export const ActivityRow = Schema.Struct({
  ...Activity.fields,
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});
