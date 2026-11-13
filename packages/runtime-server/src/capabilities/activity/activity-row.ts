import { Activity } from "@recount/domain/activity";
import { Schema } from "effect";

export const ActivityRow = Schema.Struct({
  ...Activity.fields,
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});
